import json
def comp(i,t,l,s,x,y): return {"id":i,"type":t,"label":l,"sublabel":s,"pos":[x,y],"size":[150,68]}
def d(name,title,rows,edges):
    comps=[comp(*r) for r in rows]
    con=[{"id":f"{a}-{b}","from":a,"to":b,**({"label":lab} if lab else {})} for a,b,lab in edges]
    json.dump({"schema_version":1,"diagram_type":"architecture","meta":{"title":title,"quality_profile":"showcase","viewBox":[1160,560]},"components":comps,"connections":con},open(name+".json","w"),indent=1)
X=[40,240,440,640,840]
d("architecture","Creator OS system architecture",[
 ("drive","external","Google Drive","Brand inbox",X[0],120),
 ("orch","backend","Orchestrator","Jobs, queue, QA",X[1],120),
 ("opus","cloud","Claude Opus","Plan + copy",X[2],120),
 ("runpod","cloud","RunPod GPU","Transcribe, render, UGC",X[3],120),
 ("r2","database","R2 storage","Media + LoRAs",X[4],120),
 ("db","database","Postgres","Pieces, usage, audit",X[1],360),
 ("app","frontend","Command Center","Approve, insights",X[2],360),
 ("postiz","messagebus","Postiz","Scheduling",X[3],360),
 ("socials","external","TikTok IG YT","+ WhatsApp Status",X[4],360)],
 [("drive","orch","new files"),("orch","opus","plan"),("opus","runpod",None),("runpod","r2","outputs"),("orch","db",None),("db","app","live SSE"),("app","postiz","approved"),("postiz","socials","post")])
d("pipeline","Content pipeline",[
 ("in","external","Drive inbox","Raw video",X[0],120),("tr","cloud","Transcribe","RunPod ~4 min",X[1],120),
 ("pl","backend","Plan","Claude Opus",X[2],120),("rd","cloud","Render","RunPod ~$0.17",X[3],120),
 ("qa","security","QA gate","Auto checks",X[4],120),("cw","backend","Copy writers","Captions, hooks",X[4],360),
 ("ap","frontend","Swipe approve","Human in loop",X[3],360),("pz","messagebus","Postiz","Scheduled",X[2],360),("out","external","Platforms","Published",X[1],360)],
 [("in","tr",None),("tr","pl",None),("pl","rd",None),("rd","qa",None),("qa","cw",None),("cw","ap",None),("ap","pz",None),("pz","out",None)])
d("ugc","Character UGC flow",[
 ("refs","external","Reference photos","Consented",X[0],120),("gate","security","Consent gate","No consent, no face",X[1],120),
 ("cap","backend","Caption refs","Qwen3-VL",X[2],120),("train","cloud","LoRA train","RunPod pod ~$24",X[3],120),
 ("lora","database","Character LoRA","R2 + volume",X[4],120),("script","backend","UGC script","Opus + UGC rules",X[1],360),
 ("gen","cloud","Generate","ComfyUI + LoRA",X[2],360),("voice","backend","Voice + captions","Fish, mux",X[3],360),("tag","security","AI-disclosed","Into QA + approve",X[4],360)],
 [("refs","gate",None),("gate","cap",None),("cap","train",None),("train","lora",None),("script","gen",None),("gen","voice",None),("voice","tag",None)])
d("security","Security layers",[
 ("net","external","Internet","Bots, scanners",X[0],240),("edge","security","CrowdSec + AppSec","Edge bans, vpatch",X[1],240),
 ("ai","security","Injection guard","LLM Guard",X[2],240),("appl","backend","App controls","Sessions, audit, limits",X[3],240),
 ("host","security","Host integrity","File watch, sshd",X[4],240),("heal","backend","Self-heal","Autoheal + WhatsApp",X[3],420),("ci","security","CI gate","gitleaks, semgrep",X[2],60)],
 [("net","edge",None),("edge","ai",None),("ai","appl",None),("appl","host",None),("appl","heal",None),("ci","appl","every PR")])
d("deploy","Deploy and onboarding",[
 ("vps","external","Fresh VPS","Ubuntu",X[0],200),("inst","backend","install.sh","Docker + secrets",X[1],200),
 ("cli","backend","creatoros connect","Keys in terminal",X[2],200),("doc","security","doctor","Live validation",X[3],200),
 ("wiz","frontend","/setup wizard","Green checklist",X[4],200),("live","cloud","First batch","Within a day",X[4],400)],
 [("vps","inst",None),("inst","cli",None),("cli","doc",None),("doc","wiz",None),("wiz","live",None)])
