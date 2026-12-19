# Realtime Database kurallarını üretir: firebase/database.rules.json
# Online oyun mesajlarında sadece bilinen alanlara, sınırlı uzunlukta izin verilir.
import json
NUM={".validate":"newData.isNumber()"}
def STR(n): return {".validate":f"newData.isString() && newData.val().length <= {n}"}
def ARR(n,child):
    r=dict(child); v=f"$i.matches(/^[0-{n-1}]$/)"
    r[".validate"]=v+(" && ("+child[".validate"]+")" if ".validate" in child else "")
    return {"$i":r}
DATA={".validate":"newData.hasChild('k')",
 "k":STR(8),"peer":STR(40),"no":NUM,"cur":NUM,"idx":NUM,"diff":NUM,"ph":STR(8),"tg":NUM,
 "ax":NUM,"py":NUM,"lx":NUM,"fo":STR(1),"si":NUM,"ad":NUM,"pd":NUM,"why":STR(200),
 "order":ARR(4,STR(40)),"names":ARR(4,STR(20)),"P":ARR(4,ARR(4,NUM)),"s":ARR(4,NUM),"f":ARR(8,NUM),
 "an":{"i":NUM,"k":STR(8),"t":NUM,"dur":NUM,"fx":NUM,"fy":NUM,"tx":NUM,"ty":NUM,"fr":ARR(7,NUM),"to":ARR(7,NUM),"$other":{".validate":False}},
 "$other":{".validate":False}}
def MSG(extra_write):
    return {".write":extra_write,
            ".validate":"newData.hasChildren(['topic', 'peer', 'ts'])",
            "topic":{".validate":"newData.val() == 'g'"},
            "peer":{".validate":"newData.val() == auth.uid"},
            "ts":{".validate":"newData.isNumber() && newData.val() <= now"},
            "data":DATA,"$other":{".validate":False}}
MEMBER="root.child('rooms').child($code).child('peers').child(auth.uid).exists()"
CODE="$code.matches(/^seksek-[a-z0-9]{4}$/)"
ev_item=MSG(f"auth != null && ((!data.exists() && newData.child('peer').val() == auth.uid && {MEMBER}) || (data.exists() && !newData.exists() && data.child('peer').val() == auth.uid))")
st=MSG(f"auth != null && {MEMBER} && (!newData.exists() || newData.child('peer').val() == auth.uid)")
rules={"rules":{".read":False,".write":False,"rooms":{"$code":{
  ".read":f"auth != null && {CODE}",
  "peers":{"$uid":{
    ".write":f"auth != null && auth.uid == $uid && {CODE}",
    ".validate":"newData.hasChildren(['p', 'ts'])",
    "p":{"nm":STR(20),"t":NUM,"v":NUM,"h":NUM,"$other":{".validate":False}},
    "ts":{".validate":"newData.isNumber() && newData.val() <= now"},
    "$other":{".validate":False}}},
  "ev":{".indexOn":["ts"],
    ".write":f"auth != null && !newData.exists() && {MEMBER}",
    "$id":ev_item},
  "st":st,
  "$other":{".validate":False}}}}}
open('firebase/database.rules.json','w').write(json.dumps(rules,indent=2)+"\n")
print('ok')
