
// -------- Helpers --------
const PLACEHOLDER = 'data:image/svg+xml;utf8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0%" stop-color="#dbeafe"/><stop offset="100%" stop-color="#bfdbfe"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="Verdana" font-size="18" fill="#1e3a8a">(Intet billede)</text></svg>`);
const q = (sel) => document.querySelector(sel);
function norm(s){return (s||'').toLowerCase().replace(/\(.*?\)/g,'').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim()}

// -------- Wikipedia: søg + summary (billede + beskrivelse + side-URL) --------
async function fetchFromWikipedia(query){
  try{
    const sUrl = `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=1`;
    const s = await fetch(sUrl).then(r=>r.json());
    const page = s?.pages?.[0];
    if(!page) return null;
    const title = page.title; // fx "Tesla Model 3"
    const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const sum = await fetch(sumUrl).then(r=>r.json());
    return {
      title,
      img: sum?.thumbnail?.source || PLACEHOLDER,
      desc: sum?.extract || '',
      pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`
    };
  } catch(e){
    return null;
  }
}

// -------- NHTSA vPIC: hent modeller for mærke --------
async function fetchModelsForMake(make){
  const url = `https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMake/${encodeURIComponent(make)}?format=json`;
  const j = await fetch(url).then(r=>r.json()).catch(()=>({Results:[]}));
  return j?.Results || [];
}

// -------- Match NHTSA-model med Wikipedia-titel --------
function matchNhtsaModel(make, wikiTitle, userText, rows){
  const titleModel = wikiTitle?.toLowerCase().startsWith(make.toLowerCase()) 
    ? wikiTitle.slice(make.length).trim() : wikiTitle;
  const nTitle = norm(titleModel);
  const nUser = norm((userText||'').replace(make,''));

  let best = rows.find(r => norm(r.Model_Name) === nTitle);
  if(!best) best = rows.find(r => norm(r.Model_Name).includes(nTitle) || nTitle.includes(norm(r.Model_Name)));
  if(!best) best = rows.find(r => norm(r.Model_Name).includes(nUser) || nUser.includes(norm(r.Model_Name)));
  if(!best) best = rows[0];
  return best || null;
}

// -------- Stats generator (stabil pr. Model_ID) --------
function statsFromModelId(id){
  const base = Number(id)||1;
  return {
    hp: 150 + (base % 200),
    top:160 + (base % 80),
    range:300 + (base % 200)
  };
}

// -------- Merge Wikipedia + NHTSA --------
async function getMergedCar(query){
  const make = (query.split(/\s+/)[0]||'').trim();
  const wiki = await fetchFromWikipedia(query);
  if(!wiki){ throw new Error('Wiki_not_found'); }
  const rows = await fetchModelsForMake(make);
  const matched = matchNhtsaModel(make, wiki.title, query, rows);
  if(!matched){ throw new Error('NHTSA_no_match'); }
  const stats = statsFromModelId(matched.Model_ID);
  return {
    make: matched.Make_Name || make,
    model: matched.Model_Name || wiki.title,
    make_id: matched.Make_ID || null,
    model_id: matched.Model_ID || null,
    img: wiki.img || PLACEHOLDER,
    desc: wiki.desc || '',
    pageUrl: wiki.pageUrl,
    ...stats
  };
}

// -------- Render kort --------
function renderCard(obj){
  return `
  <div class="card">
    <div class="badge">${obj.make_id ?? '–'}/${obj.model_id ?? '–'}</div>
    <img src="${obj.img}" alt="${obj.make} ${obj.model}" onerror="this.src='${PLACEHOLDER}'">
    <h3>${obj.make} ${obj.model}</h3>
    <div class="stat">HK: ${obj.hp}</div>
    <div class="stat">Topfart: ${obj.top} km/t</div>
    <div class="stat">Rækkevidde: ${obj.range} km</div>
    <div class="desc">${(obj.desc||'').slice(0,160)}...</div>
    <a class="link" href="${obj.pageUrl}" target="_blank" rel="noopener">Wikipedia: ${obj.make} ${obj.model}</a>
  </div>`;
}

let CarA=null, CarB=null;

async function choose(side){
  const inp = q('#'+side+'Input');
  const container = q('#card'+side.toUpperCase());
  const query = inp.value.trim();
  if(!query) return;
  container.innerHTML = '<div class="card">Henter data...</div>';
  try{
    const car = await getMergedCar(query);
    container.innerHTML = renderCard(car);
    if(side==='a') CarA=car; else CarB=car;
  }catch(e){
    container.innerHTML = '<div class="card">Kunne ikke hente data. Prøv en anden model.</div>';
  }
}

function fight(){
  const res = q('#result');
  const a = q('#cardA .card');
  const b = q('#cardB .card');
  if(!CarA || !CarB){ res.textContent='Begge brugere skal vælge en bil!'; return; }
  const scoreA = CarA.hp + CarA.top + CarA.range;
  const scoreB = CarB.hp + CarB.top + CarB.range;
  a.classList.remove('win','lose'); b.classList.remove('win','lose');
  if(scoreA>scoreB){ res.textContent='Bruger A vinder!'; a.classList.add('win'); b.classList.add('lose'); }
  else if(scoreB>scoreA){ res.textContent='Bruger B vinder!'; b.classList.add('win'); a.classList.add('lose'); }
  else { res.textContent='Uafgjort!'; }
}

function loadExamples(){
  q('#aInput').value='Tesla Model 3';
  q('#bInput').value='BMW i4';
  choose('a');
  choose('b');
}

// Wire events
q('#aBtn').addEventListener('click', ()=>choose('a'));
q('#bBtn').addEventListener('click', ()=>choose('b'));
q('#fightBtn').addEventListener('click', fight);
q('#examplesBtn').addEventListener('click', loadExamples);
