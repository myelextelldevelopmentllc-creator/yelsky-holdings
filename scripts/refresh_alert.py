"""Write a run summary; optional opt-in GitHub issue notification."""
import json
import os
import subprocess
import tempfile

repo=os.environ.get('GITHUB_REPOSITORY','')
url=os.environ.get('GITHUB_SERVER_URL','https://github.com')+'/'+repo+'/actions/runs/'+os.environ.get('GITHUB_RUN_ID','')
body='The research refresh or health check failed. Inspect the failed step: '+url+'\n\nThe previous deployment remains available. Check provider entitlement, source freshness, coverage and deployment logs before rerunning. Never put API keys in issue comments.'
summary=os.environ.get('GITHUB_STEP_SUMMARY')
if summary:
    with open(summary,'a') as file:file.write('## Research pipeline needs attention\n\n'+body+'\n')
if os.getenv('ENABLE_REFRESH_ALERTS')=='true' and repo:
    title='Research pipeline: refresh or freshness failure'
    found=subprocess.run(['gh','issue','list','--repo',repo,'--state','open','--search',title+' in:title','--json','number,title'],capture_output=True,text=True,check=True)
    existing=next((i for i in json.loads(found.stdout) if i['title']==title),None)
    with tempfile.NamedTemporaryFile(mode='w',suffix='.md') as file:
        file.write(body);file.flush()
        command=(['gh','issue','comment',str(existing['number'])] if existing else ['gh','issue','create','--title',title])
        subprocess.run([*command,'--repo',repo,'--body-file',file.name],check=True)
