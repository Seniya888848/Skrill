// ═══════════════════════════════════════════════════
//  EUROPAY — CHECKOUT LOGIC
// ═══════════════════════════════════════════════════

const AMOUNT = 940.00;
const CRYPTO_DB = {
  BTC:  { sym:'BTC',  icon:'🪙', rate:64800, dp:6, addr:'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', nets:['BTC Network','Lightning'] },
  ETH:  { sym:'ETH',  icon:'🔷', rate:3420,  dp:5, addr:'0x742d35Cc6634C0532925a3b8D4C9D0e6d5cF7e1',  nets:['Ethereum','Base','Arbitrum'] },
  USDT: { sym:'USDT', icon:'🟢', rate:1.00,  dp:2, addr:'TGrAHqtBpWMqW6g8VhLZwXRGGnpVhJrLaF',        nets:['TRC-20','ERC-20','BEP-20'] },
  USDC: { sym:'USDC', icon:'🔵', rate:1.00,  dp:2, addr:'0x742d35Cc6634C0532925a3b8D4C9D0e6d5cF7e1',  nets:['ERC-20','Polygon','Solana'] },
  SOL:  { sym:'SOL',  icon:'🌐', rate:172,   dp:4, addr:'7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAs8', nets:['Solana'] },
  BNB:  { sym:'BNB',  icon:'⬡',  rate:595,   dp:4, addr:'bnb1g5p04snezgpky203fq6da9qyjsy2k9kzr5yuhl', nets:['BEP-20'] },
};

let curMethod = 'card', curCoin = 'BTC', netIdx = 0;
let timerSec = 900, timerInt = null;
let cardNet = 'unknown';

// ── HELPERS ─────────────────────────────────
const $ = id => document.getElementById(id);
function showToast(msg, t = '') {
  const el = $('toast');
  el.textContent = msg;
  el.className = `toast show ${t}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.className = 'toast', 2600);
}
function setLoad(on, title) {
  if (title) $('loadTitle').textContent = title;
  $('loadOverlay').classList.toggle('open', on);
}
function luhn(n) {
  return n.replace(/\D/g,'').split('').reverse().map(Number)
    .reduce((s,d,i) => { if(i%2){d*=2;if(d>9)d-=9;} return s+d; }, 0) % 10 === 0;
}
function detNet(n) {
  if (/^4/.test(n)) return 'Visa';
  if (/^5[1-5]|^2[2-7]/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'Amex';
  if (/^6011|^65/.test(n)) return 'Discover';
  if (/^6304|^6759|^676[1-3]/.test(n)) return 'Maestro';
  return 'unknown';
}
function netLogo(n) {
  return { Visa:'💙', Mastercard:'🔴', Amex:'🟦', Discover:'🟠', Maestro:'🟣' }[n] || '💳';
}
function fState(id, s) {
  const f = $(id);
  f.classList.remove('valid-field','invalid-field');
  if (s === 'ok') f.classList.add('valid-field');
  if (s === 'err') f.classList.add('invalid-field');
}

// ── STEPS ───────────────────────────────────
function setStep(n) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  $(`pg${n}`).classList.add('active');
  $('trackFill').style.width = (n / 3 * 100) + '%';
  const labels = ['sp1','sp2','sp3'];
  labels.forEach((id, i) => {
    const el = $(id);
    el.className = 'step-pill' + (i+1 < n ? ' done' : i+1 === n ? ' active' : '');
    const num = el.querySelector('.snum');
    num.textContent = i+1 < n ? '✓' : i+1;
  });
  $('backBtn').style.display = n === 3 ? 'none' : '';
}

function goBack() {
  const pg = document.querySelector('.page.active');
  const idx = parseInt(pg.id.replace('pg',''));
  if (idx > 1) setStep(idx - 1);
}

function goToPayment() {
  const name = $('iName').value.trim();
  const email = $('iEmail').value.trim();
  if (!name || name.length < 2) { showToast('Enter your name', 'err'); return; }
  if (!email || !/.+@.+\..+/.test(email)) { showToast('Enter a valid email', 'err'); return; }
  setStep(2);
}

// ── METHODS ─────────────────────────────────
function setMethod(m) {
  curMethod = m;
  document.querySelectorAll('.mtab').forEach(t => t.classList.toggle('active', t.dataset.m === m));
  ['card','crypto','wise','revolut','sepa','uk'].forEach(id => {
    $(`view-${id}`).style.display = id === m ? '' : 'none';
  });
  const labels = { card:'Pay €940.00', crypto:'I\'ve sent the payment', wise:'Confirm payment', revolut:'Confirm payment', sepa:'Confirm payment', uk:'Confirm payment' };
  $('payBtnText').textContent = labels[m] || 'Pay €940.00';

  if (m === 'crypto') { buildCoins(); updateCrypto(); startTimer(); }
}

// ── CARD LOGIC ───────────────────────────────
function onNum(el) {
  let v = el.value.replace(/\D/g, '');
  const net = detNet(v); cardNet = net;
  const amex = net === 'Amex';
  v = v.substring(0, amex ? 15 : 16);
  if (amex) {
    const m = v.match(/^(\d{0,4})(\d{0,6})(\d{0,5})$/);
    v = [m[1], m[2], m[3]].filter(Boolean).join(' ');
  } else {
    v = v.replace(/(.{4})/g, '$1 ').trim();
  }
  el.value = v;
  const raw = v.replace(/\s/g, ''), len = amex ? 15 : 16;
  const pad = (raw + '•'.repeat(len)).substring(0, len);
  const g = amex ? [pad.slice(0,4), pad.slice(4,10), pad.slice(10)] : [pad.slice(0,4), pad.slice(4,8), pad.slice(8,12), pad.slice(12)];
  $('cpNum').textContent = g.join(' ');
  const logo = netLogo(net);
  $('sfNet').textContent = logo;
  $('cpLogo').textContent = logo;
  if (raw.length >= len) {
    const ok = luhn(raw);
    fState('sf-num', ok ? 'ok' : 'err');
    $('numV').textContent = ok ? '✓' : '✗';
  } else { fState('sf-num', ''); $('numV').textContent = ''; }
}
function valNum() {
  const raw = $('fNum').value.replace(/\D/g,'');
  if (raw && !luhn(raw)) { fState('sf-num', 'err'); showToast('Invalid card number', 'err'); }
}
function onCName(el) {
  el.value = el.value.toUpperCase().replace(/[^A-Z\s]/g, '');
  $('cpName').textContent = el.value || 'FULL NAME';
}
function valName() {
  const v = $('fName').value.trim();
  if (!v) return;
  fState('sf-name', v.length >= 2 ? 'ok' : 'err');
  $('nameV').textContent = v.length >= 2 ? '✓' : '✗';
}
function onExp(el) {
  let v = el.value.replace(/\D/g,'');
  if (v.length > 2) v = v.slice(0,2) + ' / ' + v.slice(2,4);
  el.value = v;
  const raw = v.replace(/[\s\/]/g,'');
  $('cpExp').textContent = (raw.slice(0,2)||'MM') + '/' + (raw.slice(2,4)||'YY');
}
function valExp() {
  const raw = $('fExp').value.replace(/[\s\/]/g,'');
  if (raw.length < 4) return;
  const mo = parseInt(raw.slice(0,2)), yr = parseInt('20'+raw.slice(2,4)), now = new Date();
  const ok = mo >= 1 && mo <= 12 && (yr > now.getFullYear() || (yr === now.getFullYear() && mo >= now.getMonth()+1));
  fState('sf-exp', ok ? 'ok' : 'err');
  $('expV').textContent = ok ? '✓' : '✗';
  if (!ok) showToast('Card expired or invalid date', 'err');
}
function onCvv(el) { el.value = el.value.replace(/\D/g,'').slice(0, cardNet === 'Amex' ? 4 : 3); }
function valCvv() {
  const l = $('fCvv').value.length, exp = cardNet === 'Amex' ? 4 : 3;
  fState('sf-cvv', l === exp ? 'ok' : l > 0 ? 'err' : '');
  $('cvvV').textContent = l === exp ? '✓' : l > 0 ? '✗' : '';
}
function cvvFocus(on) {
  $('cardPreview').style.background = on
    ? 'linear-gradient(135deg,#0d1528 0%,#152040 100%)'
    : 'linear-gradient(135deg,#1a1f5e 0%,#2d3791 50%,#1a3a6e 100%)';
}
function fillCard(btn, last4, net) {
  document.querySelectorAll('.saved-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  $('fNum').value = `•••• •••• •••• ${last4}`;
  $('cpNum').textContent = `•••• •••• •••• ${last4}`;
  const logo = netLogo(net === 'MC' ? 'Mastercard' : net);
  $('sfNet').textContent = logo; $('cpLogo').textContent = logo;
  $('fName').value = 'JOHN SMITH'; $('cpName').textContent = 'JOHN SMITH';
  $('fExp').value = '12 / 27'; $('cpExp').textContent = '12/27';
  fState('sf-num','ok'); $('numV').textContent='✓';
  fState('sf-name','ok'); $('nameV').textContent='✓';
  fState('sf-exp','ok'); $('expV').textContent='✓';
  showToast(`Card ••${last4} selected`, 'ok');
}
function clearCardForm() {
  ['fNum','fName','fExp','fCvv'].forEach(id => $(id).value = '');
  $('cpNum').textContent = '•••• •••• •••• ••••';
  $('cpName').textContent = 'FULL NAME';
  $('cpExp').textContent = 'MM/YY';
  $('cpLogo').textContent = '💳';
  $('sfNet').textContent = '💳';
  ['sf-num','sf-name','sf-exp','sf-cvv'].forEach(id => fState(id,''));
  ['numV','nameV','expV','cvvV'].forEach(id => $(id).textContent = '');
  document.querySelectorAll('.saved-chip').forEach(c => c.classList.remove('active'));
}

// ── CRYPTO ───────────────────────────────────
function buildCoins() {
  $('cryptoCoins').innerHTML = Object.entries(CRYPTO_DB).map(([k,c]) =>
    `<button class="ccoin ${k===curCoin?'active':''}" onclick="selCoin('${k}')">
      <span class="ccoin-icon">${c.icon}</span>${c.sym}
    </button>`
  ).join('');
}
function selCoin(k) { curCoin = k; netIdx = 0; buildCoins(); updateCrypto(); }
function updateCrypto() {
  const c = CRYPTO_DB[curCoin];
  const amt = (AMOUNT / c.rate).toFixed(c.dp);
  $('cryptoAddr').value = c.addr;
  $('qrImg').src = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(c.addr)}&bgcolor=ffffff&color=000000&margin=10`;
  $('qrImg').style.display = '';
  $('payBtnText').textContent = `Pay €${AMOUNT.toFixed(2)} (${amt} ${c.sym})`;
  $('netPills').innerHTML = c.nets.map((n,i) =>
    `<span class="net-pill ${i===netIdx?'active':''}" onclick="selNet(${i},'${k}')">${n}</span>`
  ).join('');
}
function selNet(i) { netIdx = i; updateCrypto(); }
function copyAddr() {
  navigator.clipboard.writeText(CRYPTO_DB[curCoin].addr).catch(() => {});
  const btn = $('addrCopy');
  btn.textContent = 'Copied!';
  btn.classList.add('copied');
  setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('copied'); }, 2000);
  showToast('Address copied', 'ok');
}
function startTimer() {
  if (timerInt) clearInterval(timerInt);
  timerSec = 900;
  timerInt = setInterval(() => {
    timerSec--;
    const tv = $('timerVal');
    if (!tv) { clearInterval(timerInt); return; }
    const m = Math.floor(timerSec/60).toString().padStart(2,'0');
    const s = (timerSec%60).toString().padStart(2,'0');
    tv.textContent = `${m}:${s}`;
    if (timerSec < 120) tv.style.color = '#e53935';
    if (timerSec <= 0) clearInterval(timerInt);
  }, 1000);
}

// ── COPY ────────────────────────────────────
function mc(text, btn) {
  navigator.clipboard.writeText(text).catch(() => {});
  btn.textContent = '✓'; btn.classList.add('copied');
  setTimeout(() => { btn.textContent = '📋'; btn.classList.remove('copied'); }, 1800);
  showToast('Copied', 'ok');
}

// ── PAYMENT ──────────────────────────────────
function doPayment() {
  if (curMethod === 'card') {
    const num = $('fNum').value.replace(/\D/g,'');
    const name = $('fName').value.trim();
    const exp = $('fExp').value.replace(/\D/g,'');
    const cvv = $('fCvv').value;
    if (!num || num.length < 13) { showToast('Enter your card number', 'err'); return; }
    if (!name || name.length < 2) { showToast('Enter cardholder name', 'err'); return; }
    if (!exp || exp.length < 4) { showToast('Enter expiry date', 'err'); return; }
    if (!cvv || cvv.length < 3) { showToast('Enter CVV', 'err'); return; }
    setLoad(true, 'Contacting your bank…');
    setTimeout(() => { setLoad(false); show3ds(); }, 2000);
  } else if (curMethod === 'crypto') {
    setLoad(true, 'Verifying on blockchain…');
    setTimeout(() => { setLoad(false); showResult('success'); }, 3000);
  } else {
    setLoad(true, 'Processing transfer…');
    setTimeout(() => { setLoad(false); showResult('success'); }, 2000);
  }
}

// ── 3DS ─────────────────────────────────────
function show3ds() {
  const row = $('otpRow'); row.innerHTML = '';
  for (let i = 0; i < 6; i++) {
    const inp = document.createElement('input');
    inp.type = 'text'; inp.maxLength = 1; inp.className = 'otp-inp'; inp.inputMode = 'numeric';
    inp.addEventListener('input', e => {
      if (e.target.value && i < 5) row.querySelectorAll('.otp-inp')[i+1].focus();
      $('otpConfirm').disabled = ![...row.querySelectorAll('.otp-inp')].every(x => x.value);
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !e.target.value && i > 0) row.querySelectorAll('.otp-inp')[i-1].focus();
    });
    row.appendChild(inp);
  }
  $('otpBackdrop').classList.add('open');
  setTimeout(() => row.querySelectorAll('.otp-inp')[0].focus(), 100);
}
function closeOtp(e) { if (e.target === $('otpBackdrop')) $('otpBackdrop').classList.remove('open'); }
function submit3ds() {
  $('otpBackdrop').classList.remove('open');
  setLoad(true, 'Authorising payment…');
  setTimeout(() => { setLoad(false); showResult('success'); }, 2200);
}

// ── RESULT ───────────────────────────────────
function showResult(type) {
  setStep(3);
  const txn = 'pi_' + Math.random().toString(36).slice(2, 14).toUpperCase();
  const wrap = $('resultWrap');
  if (type === 'success') {
    wrap.innerHTML = `
      <div class="result-icon ok">✓</div>
      <div class="result-title ok">Payment successful</div>
      <div class="result-sub">Your payment of <strong>€940.00</strong> has been processed. A receipt has been sent to <strong>${$('iEmail').value || 'your email'}</strong>.</div>
      <div class="result-txn">Transaction: ${txn}</div>
      <div class="result-btns">
        <button class="pay-btn" style="max-width:200px" onclick="showToast('Receipt downloading…','ok')">↓ Download receipt</button>
        <button class="pay-btn secondary" style="max-width:160px" onclick="resetAll()">New payment</button>
      </div>`;
    showToast('Payment confirmed!', 'ok');
  } else {
    wrap.innerHTML = `
      <div class="result-icon err">✕</div>
      <div class="result-title err">Payment declined</div>
      <div class="result-sub">Your card was declined. Please check your details or try a different payment method.</div>
      <div class="result-btns">
        <button class="pay-btn" style="max-width:160px" onclick="setStep(2)">Try again</button>
        <button class="pay-btn secondary" style="max-width:160px" onclick="resetAll()">Cancel</button>
      </div>`;
  }
}
function resetAll() {
  clearCardForm();
  ['iName','iEmail','iCountry','iPostal'].forEach(id => $(id).value = '');
  setStep(1);
  setMethod('card');
  $('resultWrap').innerHTML = '';
}

// ── PASTE OTP ────────────────────────────────
document.addEventListener('paste', e => {
  const inputs = $('otpRow')?.querySelectorAll('.otp-inp');
  if (!inputs || !document.activeElement?.classList.contains('otp-inp')) return;
  const txt = e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6);
  if (txt.length === 6) {
    e.preventDefault();
    [...inputs].forEach((inp, i) => inp.value = txt[i] || '');
    inputs[5].focus();
    $('otpConfirm').disabled = false;
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') $('otpBackdrop').classList.remove('open');
});

// ── INIT ────────────────────────────────────
setMethod('card');