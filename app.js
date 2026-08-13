// The micro:bit reverses the stock Nordic UART convention: ...0002 is the board's
// TX (notify only, board → browser) and ...0003 is its RX (write, browser → board).
// Swapping these makes startNotifications() and writeValue() both land on the wrong
// characteristic, which Chrome reports as "NotSupportedError: GATT Error: Not supported."
const UART_SERVICE='6e400001-b5a3-f393-e0a9-e50e24dcca9e',UART_TX='6e400002-b5a3-f393-e0a9-e50e24dcca9e',UART_RX='6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const BLE_TIMEOUT_MS=10000,BLE_SETTLE_MS=400;let lastDisconnectAt=0;
const $=s=>document.querySelector(s), enc=new TextEncoder(), dec=new TextDecoder();
// speed is the mecanumRobotV2 extension's 0-100 scale, not a raw 0-255 PWM duty.
// 25 is what the known-working Keyestudio program uses.
let device,rx,rxNoResponse=false,connected=false,buffer='',held=null,speed=25;
const toast=msg=>{const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(t._id);t._id=setTimeout(()=>t.classList.remove('show'),2200)};
function state(on,label=on?'Connected':'Not connected'){connected=on;$('#status').textContent=label;$('#statusDot').classList.toggle('on',on);$('#connect').textContent=on?'Disconnect':'Connect micro:bit'}
// Web Bluetooth's setup calls can hang forever instead of rejecting — getPrimaryService()
// in particular. Without a timeout the button sticks on "Pairing…" with no way back.
const step=(promise,label)=>new Promise((resolve,reject)=>{const id=setTimeout(()=>reject(Object.assign(new Error(label+' timed out'),{name:'TimeoutError',step:label})),BLE_TIMEOUT_MS);promise.then(v=>{clearTimeout(id);resolve(v)},e=>{clearTimeout(id);e.step=label;reject(e)})});
async function send(line){if(!connected||!rx)return;const data=enc.encode(line+'\n');try{await(rxNoResponse?rx.writeValueWithoutResponse(data):rx.writeValue(data))}catch(e){toast('Command not sent');state(false)}}
async function disconnect(){device?.gatt?.disconnect();lastDisconnectAt=Date.now();rx=null;state(false)}
async function connect(){if(connected)return disconnect();if(!navigator.bluetooth){toast('Web Bluetooth is not available in this browser');return}
  try{state(false,'Pairing…');
    // Calling requestDevice() straight after a disconnect can silently fail to open the
    // chooser — the stack has not finished tearing the old link down. Let it settle.
    const since=Date.now()-lastDisconnectAt;if(since<BLE_SETTLE_MS)await new Promise(r=>setTimeout(r,BLE_SETTLE_MS-since));
    // The micro:bit advertises its name only, never the UART service UUID, so filter
    // by name and declare UART as an optional service to keep GATT access allowed.
    device=await step(navigator.bluetooth.requestDevice({filters:[{namePrefix:'BBC micro:bit'},{namePrefix:'uBit'}],optionalServices:[UART_SERVICE]}),'requestDevice');
    if(device._k4Listener)device.removeEventListener('gattserverdisconnected',device._k4Listener);
    // rx is cleared first so release()'s STOP is dropped by send() rather than
    // failing against a dead link and raising a misleading "Command not sent".
    device._k4Listener=()=>{rx=null;release();lastDisconnectAt=Date.now();state(false);toast('Robot disconnected')};
    device.addEventListener('gattserverdisconnected',device._k4Listener);
    const server=await step(device.gatt.connect(),'gatt.connect');
    const service=await step(server.getPrimaryService(UART_SERVICE),'getPrimaryService');
    rx=await step(service.getCharacteristic(UART_RX),'getCharacteristic RX');
    rxNoResponse=!!(rx.properties&&rx.properties.writeWithoutResponse&&rx.writeValueWithoutResponse);
    const tx=await step(service.getCharacteristic(UART_TX),'getCharacteristic TX');
    await step(tx.startNotifications(),'startNotifications');
    tx.addEventListener('characteristicvaluechanged',onData);
    state(true);toast('Robot ready');send('HELLO')
  }catch(e){
    // A half-open GATT server left behind here wedges every later attempt at the same
    // step, which looks like "retrying never helps".
    try{if(device?.gatt?.connected)device.gatt.disconnect()}catch(_){}
    rx=null;lastDisconnectAt=Date.now();state(false);
    if(e.name!=='NotFoundError')toast('Could not connect at '+(e.step||'?')+' ('+e.name+'): '+e.message)
  }}
function onData(e){buffer+=dec.decode(e.target.value);const lines=buffer.split(/\r?\n/);buffer=lines.pop();lines.forEach(parse)}
// The V2 board has three line sensors, not two.
function parse(line){const [type,...v]=line.trim().split(/\s+/);if(type==='DIST')$('#distance').textContent=v[0];if(type==='LINE'){showSensor('#lineLeft',v[0]);showSensor('#lineCenter',v[1]);showSensor('#lineRight',v[2])}if(type==='VER')$('#status').textContent='Connected · '+v[0];
// The firmware acknowledges every command it parses. Nothing in the UI depends on
// this, but it is the only direct evidence that browser → board writes arrive.
if(type==='ACK')console.log('[BLE] ack',v[0])}
function showSensor(sel,v){const el=$(sel);el.textContent=v==='1'?'LINE':'CLEAR';el.style.color=v==='1'?'#35d3c8':'#91a4bd'}
function drive(dir){if(dir==='stop')return release();held=dir;document.querySelectorAll('[data-drive]').forEach(b=>b.classList.toggle('active',b.dataset.drive===dir));send(`DRV ${dir} ${speed}`)}
function release(){if(!held&&!connected)return;held=null;document.querySelectorAll('[data-drive]').forEach(b=>b.classList.remove('active'));send('STOP')}
$('#connect').addEventListener('click',connect);$('#stop').addEventListener('click',release);
document.querySelectorAll('[data-drive]').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();drive(b.dataset.drive)});b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('pointerleave',e=>{if(e.buttons)release()})});
$('#speed').addEventListener('input',e=>{$('#speedOut').textContent=speed=+e.target.value;if(held)drive(held)});$('#servo').addEventListener('input',e=>{$('#servoOut').textContent=e.target.value+'°';send('SERVO '+e.target.value)});
['ledLeft','ledRight'].forEach((id,i)=>$('#'+id).addEventListener('click',e=>{const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);send(`LED ${i?'R':'L'} ${on?1:0}`)}));
const keys={w:'f',a:'l',s:'b',d:'r',q:'fl',e:'fr',z:'bl',c:'br'};
addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='Space'){e.preventDefault();release()}else if(keys[e.key.toLowerCase()])drive(keys[e.key.toLowerCase()])});addEventListener('keyup',e=>{if(keys[e.key.toLowerCase()])release()});addEventListener('blur',release);state(false);

// ── Firmware dialog ────────────────────────────────────────────────────────
// The source is embedded in a text/plain script block rather than fetched:
// this page is normally opened from file://, where fetch() is blocked, so a
// runtime read would fail precisely when someone needs the code.
// ^\r?\n, not ^\n: these files are CRLF on disk, so stripping only the \n
// leaves a stray carriage return at the top of the shown — and copied — code.
const fwModal=$('#fwModal'), fwSrc=(document.getElementById('fwSource')?.textContent||'').replace(/^\r?\n/,'');
$('#fwCode').textContent=fwSrc;
// Version comes from the firmware itself, so the dialog cannot claim a build
// the file is not. Falls back to a dash rather than inventing a number.
const fwVer=(fwSrc.match(/uartWriteLine\("VER ([^"]+)"\)/)||[])[1];
$('#fwVersion').textContent=fwVer||'—';
$('#fwBuilt').textContent=document.getElementById('fwSource')?.dataset.built||'—';

const openFw=on=>{fwModal.hidden=!on;document.body.style.overflow=on?'hidden':''};
$('#fwBtn').addEventListener('click',()=>openFw(true));
fwModal.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>openFw(false)));
addEventListener('keydown',e=>{if(e.key==='Escape'&&!fwModal.hidden)openFw(false)});

// navigator.clipboard needs a secure context; file:// qualifies in Chrome but
// not everywhere, so fall back to a selection copy rather than failing silently.
async function copyText(text,label){
  try{await navigator.clipboard.writeText(text);toast(label+' copied')}
  catch(_){const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();
    try{document.execCommand('copy');toast(label+' copied')}catch(__){toast('Copy failed — select the text manually')}
    ta.remove()}
}
$('#fwCopy').addEventListener('click',()=>copyText(fwSrc,'Firmware code'));
// Targets are a mix of <input> and <pre>, so read whichever the node has.
fwModal.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',()=>{const t=$(b.dataset.copy);copyText(t.value!==undefined?t.value:t.textContent,'Text')}));
