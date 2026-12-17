const express = require("express");
const http = require("http");
const { WebSocketServer } = require("ws");
const crypto = require("crypto");
const app = express();
app.use(express.static("public"));
app.get("/health", (_, res) => res.json({ ok: true, app: "WatchCircle" }));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const rooms = new Map();
function code(){return crypto.randomBytes(3).toString("hex").toUpperCase()}
function send(ws,data){if(ws.readyState===1)ws.send(JSON.stringify(data))}
function broadcast(room,data,except){for(const peer of room.members.values())if(peer!==except)send(peer,data)}
function roomState(room){return [...room.members.values()].map(p=>({id:p.clientId,name:p.displayName,owner:p.clientId===room.ownerId,muted:!!p.muted,camera:!!p.camera}))}
wss.on("connection",ws=>{
 ws.clientId=crypto.randomUUID();
 ws.on("message",raw=>{
  let msg;try{msg=JSON.parse(raw.toString())}catch{return}
  if(msg.type==="create"||msg.type==="join"){
   let roomCode=(msg.code||"").toUpperCase().trim();
   if(msg.type==="create"){do{roomCode=code()}while(rooms.has(roomCode));rooms.set(roomCode,{code:roomCode,name:String(msg.roomName||"Movie Night").slice(0,50),ownerId:ws.clientId,members:new Map(),chatEnabled:true,private:!!msg.private})}
   const room=rooms.get(roomCode);
   if(!room)return send(ws,{type:"error",message:"Room not found. Check the code and try again."});
   if(room.members.size>=12)return send(ws,{type:"error",message:"This room is full (12 people max)."});
   ws.roomCode=roomCode;ws.displayName=String(msg.name||"Guest").trim().slice(0,24)||"Guest";ws.muted=false;ws.camera=false;room.members.set(ws.clientId,ws);
   send(ws,{type:"joined",id:ws.clientId,code:roomCode,roomName:room.name,ownerId:room.ownerId,members:roomState(room),chatEnabled:room.chatEnabled});
   broadcast(room,{type:"members",members:roomState(room)},ws);broadcast(room,{type:"peer-joined",id:ws.clientId,name:ws.displayName},ws);return
  }
  const room=rooms.get(ws.roomCode);if(!room||!room.members.has(ws.clientId))return;
  if(msg.type==="chat"){if(!room.chatEnabled)return;const item={type:"chat",id:ws.clientId,name:ws.displayName,text:String(msg.text||"").slice(0,500),time:new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})};if(item.text.trim())broadcast(room,item);send(ws,item)}
  else if(msg.type==="reaction")broadcast(room,{type:"reaction",emoji:String(msg.emoji||"🔥").slice(0,8),name:ws.displayName});
  else if(msg.type==="signal"){const target=room.members.get(msg.to);if(target)send(target,{type:"signal",from:ws.clientId,signal:msg.signal})}
  else if(msg.type==="profile"){ws.displayName=String(msg.name||"Guest").trim().slice(0,24)||"Guest";broadcast(room,{type:"members",members:roomState(room)})}
  else if(msg.type==="status"){ws.muted=!!msg.muted;ws.camera=!!msg.camera;broadcast(room,{type:"members",members:roomState(room)})}
  else if(msg.type==="owner"){if(ws.clientId!==room.ownerId)return;if(msg.action==="chat")room.chatEnabled=!!msg.value;if(msg.action==="rename"){const target=room.members.get(msg.memberId);if(target)target.displayName=String(msg.name||"Guest").slice(0,24)}if(msg.action==="kick"&&msg.memberId!==room.ownerId){const target=room.members.get(msg.memberId);if(target){send(target,{type:"kicked"});target.close()}}broadcast(room,{type:"members",members:roomState(room),chatEnabled:room.chatEnabled})}
  else if(msg.type==="room-update"&&ws.clientId===room.ownerId){room.name=String(msg.name||room.name).slice(0,50);broadcast(room,{type:"room-info",roomName:room.name})}
 });
 ws.on("close",()=>{const room=rooms.get(ws.roomCode);if(!room)return;room.members.delete(ws.clientId);if(room.members.size===0)rooms.delete(room.code);else{if(room.ownerId===ws.clientId)room.ownerId=room.members.keys().next().value;broadcast(room,{type:"members",members:roomState(room),ownerId:room.ownerId});broadcast(room,{type:"peer-left",id:ws.clientId})}});
});
const port=process.env.PORT||3000;server.listen(port,()=>console.log(`WatchCircle running at http://localhost:${port}`));