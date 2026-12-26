// Each device keeps a non-extractable key and the last authenticated snapshot.
// Sharing a code is a one-time setup. Only ciphertext crosses the network.
// This record belongs only to the encrypted vault, never to privateRecordKey.
// Older clients reject its unknown key instead of rewriting an incomplete vault.
const vaultTemplates="yelsky.shell.v1.templates";
class WorkspaceSyncError extends Error {}
function checkVaultTemplates(value) {
  const invalid=()=>{throw new WorkspaceSyncError("Invalid or incompatible named workspaces. Check the saved layouts in this report.");};
  let list;
  try {list=JSON.parse(value);} catch {invalid();}
  // Only the shell's own compact representation is accepted. In particular,
  // duplicate JSON keys must not smuggle additional fields into a snapshot.
  if(!Array.isArray(list)||list.length>20||JSON.stringify(list)!==value) invalid();
  const shape=(obj,required,optional=[])=>obj && typeof obj==="object" && !Array.isArray(obj) &&
    required.every(k=>Object.hasOwn(obj,k)) && Object.keys(obj).every(k=>required.includes(k)||optional.includes(k));
  const keys=new Set(report.rows.map(securityKey)), names=new Set();
  const issuer=k=>k===null||keys.has(k);
  const tabs=Array.from(document.querySelectorAll("[data-terminal-tab]"),b=>b.dataset.terminalTab);
  const destinations=researchDestinations();
  for(const item of list) {
    if(!shape(item,["name","target","layout"])) invalid();
    const {name,target:t,layout:l}=item;
    if(typeof name!=="string"||!name||name.length>48||name!==name.trim()||
        /[\x00-\x1f\x7f]/.test(name)||names.has(name)) invalid();
    names.add(name);
    if(!shape(t,["route","tab","key"],["panel","publication","issuerFilter"])||
        typeof t.route!=="string"||!Object.hasOwn(viewNames,t.route)||!issuer(t.key)) invalid();
    if(["terminal","brain","investments"].includes(t.route)?!tabs.includes(t.tab):t.tab!==null) invalid();
    if(Object.hasOwn(t,"panel")&&!destinations.some(d=>d.panel===t.panel&&d.route===t.route&&d.tab===t.tab)) invalid();
    if(Object.hasOwn(t,"publication")&&(t.route!=="desk"||t.panel||!publicationRouter?.valid(t.publication))) invalid();
    if(Object.hasOwn(t,"issuerFilter")&&(t.panel!=="filing-monitor"||t.issuerFilter!==true||!t.key)) invalid();
    if(!shape(l,["research","inspector","entities","open","metric"],["dock","releases"])||
        !["","A","B"].includes(l.research)||!["","A","B"].includes(l.inspector)||
        typeof l.open!=="boolean"||!Array.from($("shell-metric").options).some(o=>o.value===l.metric)||
        !shape(l.entities,[],["research","inspector","A","B"])||!Object.values(l.entities).every(issuer)) invalid();
    if(Object.hasOwn(l,"dock")) {
      const dock=inspectorDock(l.dock);
      if(!shape(l.dock,["edge","size"])||l.dock.edge!==dock.edge||l.dock.size!==dock.size) invalid();
    }
    if(Object.hasOwn(l,"releases")&&l.releases!==null) {
      const releases=releaseLayout(l.releases);
      if(!shape(l.releases,["first","second","split"])||!releases||l.releases.split!==releases.split) invalid();
    }
  }
}

// Merge named entries, not the entire list. Deleting the last template writes
// an explicit [] in the shell. A missing key on a previously paired client
// is not evidence of a deliberate deletion.
function mergeWorkspaces(base,local,remote,choose,review=false) {
  if(base!==undefined&&(local===undefined||remote===undefined))
    throw new WorkspaceSyncError("A workspace list is missing. Restore it on a compatible device.");
  if((!review&&local===base)||local===remote) return {value:remote,conflicts:[]};
  if(!review&&remote===base) return {value:local,conflicts:[]};
  const index=raw=>new Map(JSON.parse(raw??"[]").map(item=>[item.name,JSON.stringify(item)]));
  const before=index(base), here=index(local), there=index(remote);
  const entries=[],conflicts=[];
  for(const name of new Set([...there.keys(),...here.keys()])) {
    const old=before.get(name),a=here.get(name),b=there.get(name);
    let value=a;
    if(!review&&a===old) value=b;
    else if((review||b!==old)&&a!==b) {
      if(!choose) conflicts.push(name);
      else if(choose(name)) value=b;
    }
    if(value!==undefined) entries.push(JSON.parse(value));
  }
  if(entries.length>20) throw new WorkspaceSyncError("Combined workspaces exceed 20. Keep fewer names before restoring.");
  return {value:JSON.stringify(entries),conflicts};
}

function mergeVault(base, local, remote, chooseWorkspace, review=false) {
  const merged=new Map(), conflicts=[];
  for (const key of new Set([...base.keys(),...local.keys(),...remote.keys()])) {
    const prior=base.get(key), here=local.get(key), there=remote.get(key);
    if(key===vaultTemplates) {
      const result=mergeWorkspaces(prior,here,there,chooseWorkspace,review);
      merged.set(key,result.value);
      conflicts.push(...result.conflicts);
      continue;
    }
    let value=here;
    // An interrupted commit may have succeeded. Even a return to the old
    // value can be an intentional undo that needs the user's decision.
    if (review && here!==there) conflicts.push(key);
    else if (here===prior) value=there;
    else if (there!==prior && here!==there) {
      if (key==="yelsky.watchlist.v1" && here!==undefined && there!==undefined) {
        const sets=[prior??"[]",here,there].map(v=>{
          const list=JSON.parse(v);
          if (!Array.isArray(list)||!list.every(x=>typeof x==="string")) throw Error("Invalid watchlist.");
          return new Set(list);
        });
        const [before,a,b]=sets;
        value=JSON.stringify([...new Set([...a,...b])].filter(x=>!before.has(x)||a.has(x)&&b.has(x)));
      } else conflicts.push(key);
    }
    if (value!==undefined) merged.set(key,value);
  }
  return {merged,conflicts};
}
// Deletion resets the server counter. A different box at an already known
// revision, or a rewind, cannot prove which local records should be removed.
function continuesVaultSnapshot(previous,item) {
  return Number.isSafeInteger(item?.revision) && item.revision>0 &&
    (item.revision>previous.revision ||
     item.revision===previous.revision && item.box===previous.box);
}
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
  const templates=tn("input"), templateChoice=tn("label");
  templates.type="checkbox";
  templates.autocomplete="off";
  templates.id="vault-templates";
  templates.style.display="inline-block";
  templates.style.width="auto";
  templateChoice.style.display="block";
  templateChoice.append(templates," Include named workspaces on this device");
  box.append(tn("h2","Private research · device vault"),
    tn("p","Sync notes, Brain decisions, watchlists, presets, drafts and the paper ledger between trusted devices. Imported documents and provider credentials stay local."),
    tn("p","Create a code and save it securely, then save your first snapshot. On other devices enter the code and restore. Enable automatic sync on each device. Anyone with the code controls this vault and lost codes cannot be recovered."),
    label,show,templateChoice,
    tn("small","Enter or create a code first. Workspace names, issuer selections and layouts are optional. Pins and navigation history stay local. Lock to change this choice."),
    actions,status);
  panel.append(box,legacy);
  const encode=bytes=>{
    let value="";
    for(let i=0;i<bytes.length;i+=8192) value+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(value).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  };
  const decode=value=>Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
  const encoder=new TextEncoder();
  const metadata=n=>encoder.encode("yelsky-vault-v1/"+n);
  function local(pair) {
    const records=new Map(Object.keys(localStorage).filter(privateRecordKey).map(k=>[k,localStorage.getItem(k)]));
    if(pair.templates===true) {
      const value=localStorage.getItem(vaultTemplates);
      if(value!==null) {
        checkVaultTemplates(value);
        records.set(vaultTemplates,value);
      }
    }
    return records;
  }
  const equal=(a,b)=>a.size===b.size && [...a].every(([k,v])=>v===b.get(k));
  let active=null,manual=null,db,timer,busy=false,epoch=0,paused=false,includeTemplates=false;
  function clearChoice() {
    manual=null;
    includeTemplates=false;
    templates.checked=false;
  }
  templates.onchange=()=>{
    if(!busy&&!active&&code.value&&confirm(templates.checked?
      "Include named workspaces in this encrypted vault? Names, issuer selections and layouts will be shared with paired devices that opt in. Older clients must update before syncing.":
      "Keep workspaces on this device only? Existing encrypted snapshots will remain unchanged.")) {
      manual=null;
      includeTemplates=templates.checked;
      status.textContent="Choice updated. Restore any existing snapshot before saving.";
    }
    controls();
  };
  const chooseWorkspace=name=>confirm("Use the other device’s version of workspace “"+name+"”, including any deletion? Cancel keeps this device’s version.");
  function device(mode,value) {
    return new Promise((resolve,reject)=>{
      const use=()=>{
        const tx=db.transaction("device",mode==="read"?"readonly":"readwrite"), store=tx.objectStore("device");
        const req=mode==="read"?store.get("pair"):mode==="write"?store.put(value,"pair"):store.delete("pair");
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(Error("Device storage unavailable."));
      };
      if(db) return use();
      const open=indexedDB.open("yelsky.private-sync",1);
      open.onupgradeneeded=()=>open.result.createObjectStore("device");
      open.onsuccess=()=>{db=open.result; use();};
      open.onerror=()=>reject(Error("Device storage unavailable."));
    });
  }
  function reset() {
    code.value="";
    code.type="password";
    show.textContent="Show code";
    clearChoice();
  }
  function controls() {
    for (const b of actions.children)
      b.disabled=busy || (active ? !["vault-lock","vault-pause"].includes(b.id) : b.id==="vault-pause");
    code.disabled=show.disabled=busy||!!active;
    templates.checked=active?active.templates===true:includeTemplates;
    templates.disabled=busy||!!active||!code.value;
    const pause=$("vault-pause");
    pause.textContent=active?.restoreRequired?"Restore required":paused?"Review conflict":"Pause automatic sync";
    if(active?.restoreRequired) pause.disabled=true;
  }
  function control(id,title,fn) {
    const b=tb(title,async()=>{
      if(busy) return;
      const started=epoch;
      busy=true;controls();
      try {await fn(started);}
      catch(error){
        if(started===epoch || id==="lock" || id==="pause")
          status.textContent=error.message||"Vault operation failed.";
      }
      finally {busy=false;controls();}
    });
    b.id="vault-"+id;
    actions.append(b);
  }
  async function credentials() {
    const value=code.value.trim();
    if (!/^[a-zA-Z0-9_-]{86}$/.test(value) || encode(decode(value))!==value)
      throw Error("Enter the complete 86-character pairing code.");
    const raw=decode(value);
    const key=await crypto.subtle.importKey("raw",raw.slice(0,32),"AES-GCM",false,["encrypt","decrypt"]);
    return {key,auth:encode(raw.slice(32))};
  }
  async function open(pair,item) {
    let records;
    try {
      const sealed=decode(item.box);
      const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:sealed.slice(0,12),
        additionalData:metadata(item.revision)},pair.key,sealed.slice(12));
      const rows=JSON.parse(new TextDecoder().decode(plain));
      if (!Array.isArray(rows)||!rows.every(row=>Array.isArray(row)&&row.length===2&&
          typeof row[0]==="string"&&(privateRecordKey(row[0])||row[0]===vaultTemplates)&&typeof row[1]==="string")) throw Error();
      records=new Map(rows);
      if(records.size!==rows.length) throw Error();
    } catch {throw Error("Cannot authenticate this snapshot. Browser records are unchanged.");}
    if(records.has(vaultTemplates)) {
      if(pair.templates!==true)
        throw new WorkspaceSyncError("This vault includes named workspaces. Opt in on this device before restoring. Both copies unchanged.");
      checkVaultTemplates(records.get(vaultTemplates));
    }
    return records;
  }
  async function send(pair,method,records,beforePut) {
    const version=pair.item?.revision||0, started=epoch;
    let body;
    if(method==="PUT") {
      const plain=encoder.encode(JSON.stringify([...records]));
      if (plain.length>670000) throw Error("Snapshot exceeds 670 KB. Nothing was sent.");
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:metadata(version+1)},pair.key,plain);
      const sealed=new Uint8Array(12+encrypted.byteLength);
      sealed.set(iv);sealed.set(new Uint8Array(encrypted),12);
      body=encode(sealed);
      if(started!==epoch) throw Error("Device pairing changed.");
      if(beforePut) await beforePut({revision:version+1,box:body});
    }
    const result=await fetch(connectedHost+"vault",{method,body,credentials:"omit",cache:"no-store",redirect:"error",
      signal:AbortSignal.timeout(18000),headers:{Authorization:"Bearer "+pair.auth,"If-Match":'"'+version+'"'}});
    if(result.status===404 && method==="GET" && pair.item) return null;
    if(result.status===404) throw Error("No snapshot for this code. Check the code or save on the first device.");
    if(result.status===409) throw Error("The vault changed. Restore and review the saved records before updating.");
    if(!result.ok) throw Error("Vault unavailable ("+result.status+").");
    if(method==="DELETE") return;
    const item=await result.json();
    if(body) item.box=body;
    return item;
  }
  function apply(pair,before,after) {
    if(!equal(before,local(pair))) return false;
    const affected=[...new Set([...before.keys(),...after.keys()])].filter(k=>before.get(k)!==after.get(k));
    const write=map=>{
      // Release space before growing records, including when rolling back a
      // partially completed restore that ran out of local storage.
      const grow=[];
      for(const k of affected) {
        const current=localStorage.getItem(k), value=map.get(k);
        if(!map.has(k)) localStorage.removeItem(k);
        else if(current!==value) {
          if(current!==null && value.length<=current.length) localStorage.setItem(k,value);
          else grow.push(k);
        }
      }
      for(const k of grow) localStorage.setItem(k,map.get(k));
    };
    try {write(after);} catch {
      write(before);
      throw Error("Insufficient browser storage. Previous records restored.");
    }
    // Other tabs get the native event. Notify this tab's existing shelf reader
    // without navigating, opening a layout, or resetting an active editor.
    if(affected.includes(vaultTemplates)) window.dispatchEvent(new StorageEvent("storage",{key:vaultTemplates}));
    if(affected.includes("yelsky.watchlist.v1")) {
      const values=JSON.parse(after.get("yelsky.watchlist.v1")||"[]");
      watched=new Set(values.filter(x=>typeof x==="string"));
      updateWatchlistBadge();
      if(!$("view-universe").hidden) render();
    }
    if(affected.includes("yelsky.scans.v1")) {
      savedScans=JSON.parse(after.get("yelsky.scans.v1")||"[]");
      presetOptions();
    }
    for (const field of document.querySelectorAll("textarea[data-private-key]")) {
      const key=field.dataset.privateKey;
      if (affected.includes(key) && field!==document.activeElement) field.value=after.get(key)||"";
    }
    return true;
  }
  function later(ms=15000) {
    clearTimeout(timer);
    if(active&&!paused) timer=setTimeout(sync,ms);
  }
  function requireRestore(pair) {
    active=pair;paused=true;controls();
    status.textContent="Sync paused · No snapshot matches this device’s saved history. Local records are unchanged. Lock, then restore with the code or create a new vault.";
  }
  // Conflict review and polling both use the latest device checkpoint under
  // the same lock. Preserve a known interruption across tabs and reloads.
  async function withSnapshot(id,run) {
    await navigator.locks.request("yelsky-vault",async()=>{
      const pair=await device("read");
      if(!pair||id!==epoch||active?.auth!==pair.auth) return;
      if(pair.restoreRequired) return requireRestore(pair);
      const base=await open(pair,pair.item);
      const item=await send(pair,"GET");
      if(id!==epoch) return;
      const pending=pair.pending;
      if(!continuesVaultSnapshot(pending?.observed||pair.item,item)) {
        pair.restoreRequired=true;
        let saved=true;
        try {await device("write",pair);} catch {saved=false;}
        if(id!==epoch) return;
        requireRestore(pair);
        if(!saved) status.textContent+=" Unable to remember this pause. Lock before leaving this page.";
        return;
      }
      const remote=await open(pair,item);
      const review=pair.reviewRequired || active?.reviewRequired || (pending &&
        (item.revision>pending.revision || item.revision===pending.revision && (pending.retried || item.box===pending.box)));
      if(id===epoch) await run(pair,item,base,remote,review);
    });
  }
  async function commitSnapshot(id,pair,item,remote,here,merged,confirmed=false) {
    // GET may overtake a timed-out PUT. Even an exact undo must claim the
    // next revision so the late PUT cannot silently replace it. If either
    // attempt wins without our acknowledgement, review any differences.
    const retried=!!pair.pending && item.revision<pair.pending.revision;
    const upload=confirmed || retried || !equal(merged,remote);
    // Journal the already sealed candidate before changing either copy. The
    // last common snapshot remains intact through a lost reply or reload.
    async function stage(candidate) {
      try {
        const pending={...candidate,retried,observed:item};
        await device("write",{...pair,pending,reviewRequired:confirmed || pair.reviewRequired});
      } catch(error) {
        // No write has reached either copy. Keep an explicit review barrier
        // if the device cannot reliably remember the interrupted operation.
        if(id===epoch) active.reviewRequired=true;
        try {await device("write",{...pair,reviewRequired:true});} catch { /* memory only */ }
        throw error;
      }
      if(id!==epoch) throw Error("Device pairing changed.");
    }
    const incoming=!equal(here,merged);
    if(!upload && incoming) await stage(item);
    const next=upload?await send({...pair,item},"PUT",merged,stage):item;
    if(id!==epoch) return;
    if(incoming && !apply(pair,here,merged)) throw Error("Local changes detected. Review again.");
    const changed=upload || incoming || pair.pending || pair.reviewRequired || pair.item.box!==next.box;
    delete pair.pending;
    delete pair.reviewRequired;
    pair.item=next;
    if(changed) await device("write",pair);
    if(id===epoch) active=pair;
  }
  async function sync() {
    if(!active||paused) return;
    if(busy||document.hidden) return later(3000);
    const id=epoch;
    try {
      await withSnapshot(id,async(pair,item,base,remote,review)=>{
        const here=local(pair), {merged,conflicts}=mergeVault(base,here,remote,undefined,review);
        if (conflicts.length) {
          paused=true;
          status.textContent="Sync paused · "+conflicts.length+" conflicting records. Both versions kept. Review conflict to choose a version.";
          controls();return;
        }
        await commitSnapshot(id,pair,item,remote,here,merged);
        if(id!==epoch) return;
        status.textContent="Automatic sync on · version "+pair.item.revision+" · checked "+new Date().toLocaleTimeString()+
          ". Reopen active editors to load remote changes.";
      });
    } catch (error) {
      if(id===epoch && error instanceof WorkspaceSyncError) {
        paused=true;
        status.textContent="Sync paused · "+error.message+" Lock to change workspace sync settings.";
        controls();
      } else if(id===epoch) status.textContent="Sync pending · "+error.message+" Retrying automatically.";
    } finally {later();}
  }
  const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("yelsky-device-vault"):null;
  async function unpair() {
    epoch++;clearTimeout(timer);
    if(active) await navigator.locks.request("yelsky-vault",()=>device("erase"));
    active=null;paused=false;reset();channel?.postMessage("lock");
    status.textContent="Locked. Automatic sync off. Browser records are unchanged.";
  }
  control("create","Create code",()=>{
    if(code.value&&!confirm("Replace this pairing code? Save the current code first.")) return;
    reset();
    code.value=encode(crypto.getRandomValues(new Uint8Array(64)));
    status.textContent="Save this code before saving a snapshot.";
  });
  control("copy","Copy code",async id=>{
    if(!code.value) throw Error("Create or enter a code first.");
    await navigator.clipboard.writeText(code.value);
    if(id!==epoch) return;
    status.textContent="Copied. Store securely, then clear your clipboard.";
  });
  code.oninput=()=>{clearChoice();controls();status.textContent="Restore a saved snapshot before updating it.";};
  control("save","Save snapshot",async id=>{
    const pair=manual||{...await credentials(),templates:includeTemplates}, records=local(pair);
    if(pair.templates&&pair.item&&!records.has(vaultTemplates)&&(await open(pair,pair.item)).has(vaultTemplates))
      throw new WorkspaceSyncError("Local workspaces missing. Restore before saving.");
    if(id!==epoch) return;
    if(!records.size) throw Error("No eligible research in this browser.");
    if(!confirm("Save "+records.size+" encrypted records, replacing the current snapshot?")) return;
    const saved=await send(pair,"PUT",records);
    if(id!==epoch) return;
    pair.item=saved;manual=pair;
    status.textContent="Encrypted snapshot saved · version "+pair.item.revision+".";
  });
  control("restore","Restore",async id=>{
    const pair={...await credentials(),templates:includeTemplates};
    if(id!==epoch) return;
    pair.item=await send(pair,"GET");
    if(id!==epoch) return;
    const records=await open(pair,pair.item);
    if(id!==epoch) return;
    const before=local(pair);
    if(records.has(vaultTemplates)) {
      const combined=mergeWorkspaces(undefined,before.get(vaultTemplates),records.get(vaultTemplates),chooseWorkspace);
      records.set(vaultTemplates,combined.value);
    }
    const changed=[...records].filter(([k,v])=>before.has(k)&&before.get(k)!==v).length;
    if(!confirm("Restore "+records.size+" records, overwriting "+changed+" differing local records? Other records stay local.")) return;
    if(!apply(pair,before,new Map([...before,...records]))) throw Error("Local changes detected. Retry restore.");
    manual=pair;
    status.replaceChildren("Restored "+records.size+" records · version "+pair.item.revision+". ",
      tb("Reload research",()=>location.reload()));
  });
  control("delete","Delete snapshot",async id=>{
    if(!manual) throw Error("Restore this vault before deleting it.");
    if(!confirm("Permanently delete the encrypted snapshot? Local records will remain.")) return;
    await send(manual,"DELETE");
    if(id!==epoch) return;
    reset();
    status.textContent="Remote snapshot deleted. Local records are unchanged.";
  });
  control("auto","Enable automatic sync",async id=>{
    if(!manual) throw Error("Save or restore a snapshot first.");
    if(!navigator.locks||!window.indexedDB) throw Error("Automatic sync requires secure browser storage.");
    if(!confirm("Trust this device? It will remember vault access and sync all eligible records, including local additions and deletions, while Graphite is open. Lock to forget access.")) return;
    await navigator.locks.request("yelsky-vault",async()=>{
      if(id!==epoch) return;
      await device("write",manual);
      if(id!==epoch) await device("erase");
    });
    if(id!==epoch) return;
    active=manual;reset();paused=false;epoch++;
    status.textContent="Automatic sync on · connecting…";
    channel?.postMessage("paired");later(100);
  });
  control("pause","Pause automatic sync",async()=>{
    if(!paused) return unpair();
    const id=epoch;
    await withSnapshot(id,async(pair,item,base,remote,review)=>{
      const here=local(pair);
      const {merged,conflicts}=mergeVault(base,here,remote,chooseWorkspace,review);
      for(const k of conflicts) {
        const text=k.replace(/^yelsky\./,"");
        if(confirm("Use the other device’s version of "+text+"? Cancel keeps this device’s version.")) {
          if(remote.has(k)) merged.set(k,remote.get(k));else merged.delete(k);
        }
      }
      if(!confirm("Apply these choices to both devices? Cancel leaves sync paused.")) return;
      if(!equal(here,local(pair))) throw Error("Local changes detected. Review again.");
      await commitSnapshot(id,pair,item,remote,here,merged,true);
      if(id===epoch) {paused=false;later(100);}
    });
  });
  control("lock","Lock",unpair);
  async function resume() {
    const id=++epoch;clearTimeout(timer);
    if(!window.indexedDB||!navigator.locks) return;
    try {
      const pair=await device("read");
      if(id!==epoch||busy||manual||!pair) return;
      reset();
      if(pair.restoreRequired) return requireRestore(pair);
      active=pair;paused=false;controls();
      status.textContent="Automatic sync on · resuming…";later(100);
    } catch { /* Manual snapshot controls remain available. */ }
  }
  if(channel) channel.onmessage=event=>{
    epoch++;clearTimeout(timer);active=null;paused=false;reset();controls();
    status.textContent="Locked on another tab.";
    if(event.data==="paired") resume();
  };
  for(const event of ["input","change","click","storage","online"]) window.addEventListener(event,()=>{
    if(active&&!paused) later(2200);
  });
  document.addEventListener("visibilitychange",()=>{if(!document.hidden) later(100);});
  window.addEventListener("pagehide",()=>{epoch++;clearTimeout(timer);reset();});
  window.addEventListener("pageshow",e=>{if(e.persisted) resume();});
  controls();resume();
}
