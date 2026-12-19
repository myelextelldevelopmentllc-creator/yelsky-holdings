// Manual encrypted snapshots. The first half of the random pairing code stays on
// the device. The independent second half authenticates requests over TLS.
function initVault() {
  const panel=$("private-storage"), legacy=tn("details");
  legacy.append(tn("summary","Organization account · requires administrator setup"),...panel.childNodes);
  const box=tn("section",undefined,"connected-panel"), actions=tn("div",undefined,"vault-actions");
  box.id="device-vault";
  const code=tn("input"), status=tn("p"), label=tn("label","Private pairing code");
  code.id="pairing-code";
  code.type="password";
  code.autocomplete="off";
  code.spellcheck=false;
  code.maxLength=100;
  label.append(code);
  status.setAttribute("role","status");
  const show=tb("Show code",()=>{
    code.type=code.type==="text"?"password":"text";
    show.textContent=code.type==="text"?"Hide code":"Show code";
  });
  box.append(tn("h2","Private research · device vault"),
    tn("p","Save an encrypted snapshot of notes, Brain decisions, watchlists, presets, model drafts and the paper ledger. Imported documents and credentials stay on this device."),
    tn("p","Create a code and save it in your password manager. Anyone with it can read, change or delete this vault. We cannot recover a lost code. Paste it on another device and choose Restore. Changes are manual."),
    label,show,actions,status);
  panel.append(box,legacy);
  let revision=0;
  const encode=bytes=>{
    let value="";
    for(let i=0;i<bytes.length;i+=8192) value+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(value).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  };
  const decode=value=>Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
  const clear=()=>{
    code.value="";
    code.type="password";
    show.textContent="Show code";
    revision=0;
    status.textContent="Locked. Browser records are unchanged.";
  };
  const encoder=new TextEncoder();
  const metadata=n=>encoder.encode("yelsky-vault-v1/"+n);
  function control(id,title,fn) {
    const b=tb(title,async()=>{
      const controls=[...box.querySelectorAll("button,input")];
      controls.forEach(el=>el.disabled=true);
      try {await fn();}
      catch(error){status.textContent=error.message||"Vault operation failed.";}
      finally {controls.forEach(el=>el.disabled=false);}
    });
    b.id="vault-"+id;
    actions.append(b);
  }
  control("create","Create code",()=>{
    if (code.value && !confirm("Replace this pairing code? Save the current code first.")) return;
    clear();
    code.value=encode(crypto.getRandomValues(new Uint8Array(64)));
    status.textContent="Save the code first, then select Save snapshot. No records have been sent.";
  });
  control("copy","Copy code",async()=>{
    if (!code.value) throw Error("Create or enter a code first.");
    await navigator.clipboard.writeText(code.value);
    status.textContent="Copied. Store securely, then clear your clipboard.";
  });
  code.oninput=()=>{revision=0;status.textContent="Restore a saved snapshot before updating it.";};
  async function transfer(method) {
    const value=code.value.trim();
    if (!/^[a-zA-Z0-9_-]{86}$/.test(value) || encode(decode(value))!==value)
      throw Error("Enter the complete 86-character pairing code.");
    const raw=decode(value);
    const key=await crypto.subtle.importKey("raw",raw.slice(0,32),"AES-GCM",false,["encrypt","decrypt"]);
    let body;
    if (method==="PUT") {
      const pairs=Object.keys(localStorage).filter(privateRecordKey).map(k=>[k,localStorage.getItem(k)]);
      if(!pairs.length) throw Error("No eligible research in this browser. Save a note or watchlist first.");
      if (!confirm("Save "+pairs.length+" browser records as your encrypted snapshot? This replaces the previous snapshot.")) return;
      const plain=encoder.encode(JSON.stringify(pairs));
      if(plain.length>670000) throw Error("Snapshot exceeds 670 KB. Nothing was sent.");
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:metadata(revision+1)},key,plain);
      const sealed=new Uint8Array(12+encrypted.byteLength);
      sealed.set(iv);
      sealed.set(new Uint8Array(encrypted),12);
      body=encode(sealed);
    }
    if (method==="DELETE" && (!revision || !confirm("Permanently delete this encrypted snapshot? Local records stay in your browser."))) {
      if(!revision) throw Error("Restore this vault before deleting it.");
      return;
    }
    status.textContent="Contacting vault…";
    const result=await fetch(connectedHost+"vault",{method,body,credentials:"omit",cache:"no-store",redirect:"error",
      signal:AbortSignal.timeout(25000),headers:{"Authorization":"Bearer "+encode(raw.slice(32)),"If-Match":'"'+revision+'"'}});
    if (result.status===404) throw Error("No snapshot for this code. Check the code or save on the first device.");
    if (result.status===409) throw Error("The vault changed. Restore and review the saved records before updating.");
    if (!result.ok) throw Error("Vault unavailable ("+result.status+"). Check the saved version before retrying.");
    if (method==="DELETE") {
      clear();
      status.textContent="Remote snapshot deleted. Local records are unchanged.";
      return;
    }
    const saved=await result.json();
    if (method==="PUT") {
      revision=saved.revision;
      status.textContent="Encrypted snapshot saved · version "+revision+". Lock when finished.";
      return;
    }
    const sealed=decode(saved.box);
    let rows;
    try {
      const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:sealed.slice(0,12),additionalData:metadata(saved.revision)},key,sealed.slice(12));
      rows=JSON.parse(new TextDecoder().decode(plain));
      if (!Array.isArray(rows) || !rows.length || !rows.every(pair=>Array.isArray(pair) && pair.length===2 &&
          typeof pair[0]==="string" && privateRecordKey(pair[0]) && typeof pair[1]==="string")) throw Error();
    } catch {throw Error("Cannot authenticate this snapshot. Browser records are unchanged.");}
    const before=rows.map(([k])=>[k,localStorage.getItem(k)]);
    const changed=before.filter(([,v],i)=>v!==null && v!==rows[i][1]).length;
    if (!confirm("Restore "+rows.length+" records, overwriting "+changed+" differing local records? Other local records will be kept.")) {
      status.textContent="Restore cancelled.";
      return;
    }
    try {
      for (const [k,v] of rows) localStorage.setItem(k,v);
    } catch {
      for (const [k] of before) localStorage.removeItem(k);
      for (const [k,v] of before) if(v!==null) localStorage.setItem(k,v);
      throw Error("Insufficient browser storage. Previous records restored.");
    }
    revision=saved.revision;
    status.replaceChildren("Restored "+rows.length+" records · version "+revision+". Save your code before reloading. ",
      tb("Reload research",()=>location.reload()));
  }
  control("save","Save snapshot",()=>transfer("PUT"));
  control("restore","Restore",()=>transfer("GET"));
  control("delete","Delete snapshot",()=>transfer("DELETE"));
  control("lock","Lock",clear);
  window.addEventListener("pagehide",clear);
}
