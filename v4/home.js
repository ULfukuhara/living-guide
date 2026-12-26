import { groupedSections, sectionTitle } from './navigation.js?v=20261011-key-equipment-1';
import { troubleItemAvailable, troubleItems, splitGasGuide, splitElectricityGuide, splitInternetGuide, splitKeyGuide } from './trouble.js?v=20261015-customer-regions-1';
import { guideHref } from '/assets/site-links.js';
import { trashToday } from './trash-today.js?v=20261218-top-a-1';
export function initHeader(){const b=document.querySelector('#homeMenuButton'),m=document.querySelector('#homeMenu');const close=()=>{m.hidden=true;b.setAttribute('aria-expanded','false');b.setAttribute('aria-label','メニューを開く');};b.onclick=()=>{m.hidden=!m.hidden;b.setAttribute('aria-expanded',String(!m.hidden));b.setAttribute('aria-label',m.hidden?'メニューを開く':'メニューを閉じる');};m.onclick=e=>{if(e.target.closest('a'))close();};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!m.hidden){close();b.focus();}});}
const menus=[['intro','はじめに','入居後まず確認','orange','home'],['equipment','お部屋・設備','使い方・お手入れ','blue','equipment'],['trash','ゴミの出し方','分別・収集日','green','trash'],['rules','暮らしのルール','生活のマナー','pink','rules'],['procedures','手続き・サポート','解約・費用・相談','purple','procedures'],['trouble','困ったとき','トラブル・相談','red','trouble']];
const shapes={"home":"<path d=\"m3 10 9-7 9 7v11h-6v-7H9v7H3z\"/>","equipment":"<path d=\"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0L21.5 5.5a6 6 0 0 1-7.9 7.9l-7.8 7.8a2.1 2.1 0 0 1-3-3l7.8-7.8a6 6 0 0 1 7.9-7.9Z\"/>","trash":"<path d=\"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7\"/>","rules":"<path d=\"M12 5v16M3 3h5l4 2 4-2h5v16h-5l-4 2-4-2H3z\"/>","procedures":"<path d=\"M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h6\"/>","trouble":"<path d=\"M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5\"/><circle cx=\"12\" cy=\"17.5\" r=\".7\" fill=\"currentColor\" stroke=\"none\"/>"};
Object.assign(shapes,{
 equipment:'<path d="m2 10 8-7 8 7M4 9v12h6v-7"/><circle cx="17" cy="17" r="3"/><path d="M17 12v2m0 6v2m-5-5h2m6 0h2m-8.5-3.5 1.4 1.4m4.2 4.2 1.4 1.4m-7 0 1.4-1.4m4.2-4.2 1.4-1.4"/>',
 trouble:'<path d="M21 11a9 9 0 0 1-9 9H3l1-5A9 9 0 1 1 21 11Z"/><path d="M9 8a3 3 0 0 1 6 0c0 2-3 2-3 4"/><circle cx="12" cy="16" r=".7" fill="currentColor" stroke="none"/>'
});
const troubleShapes={
 'no-hot-water':'<path d="M13 2c2 6-4 7-2 11 2-1 3-3 3-5 4 4 6 7 3 11-3 4-10 3-12-1C2 12 9 7 13 2Z"/>',
 'water-leak':'<path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z"/>',
 'lost-key':'<circle cx="8" cy="8" r="5"/><path d="m12 12 9 9m-5-5 3-3"/>',
 'internet-trouble':'<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0"/><circle cx="12" cy="20" r="1"/>'
};
export function mountHome(main,guide,{element:el,link,icon}){
 const home=el('div','home-screen casa-home');
 const modal=(title,build)=>{const d=el('dialog','room-dialog v4-dialog');d.setAttribute('aria-label',title);const c=el('button','room-close','閉じる ×');c.type='button';c.onclick=()=>d.close();d.append(c,el('h2','',title));build(d);d.addEventListener('close',()=>d.remove(),{once:true});d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});document.body.append(d);d.showModal();};
 const hero=el('section','v4-property');hero.append(el('h1','v4-guide-title','入居のしおり'),el('p','v4-property-name',guide.title),el('p','','入居後の暮らしをサポートします'));home.append(hero);
 const today=trashToday(guide.trashCollection);
 if(today){
  const card=el('section','v4-today');card.setAttribute('aria-label','今日のゴミ');
  const glyph=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes.trash}</svg>`;
  const day=(d,withMonth)=>`${withMonth?d.month+'月':''}${d.day}日（${d.weekday}）`;
  if(today.state==='calendar'){
   card.append(el('p','v4-today-date','年末年始の収集'));const main=el('p','v4-today-main');main.innerHTML=glyph;main.append(el('strong','','収集日が変わります'));card.append(main);
   const row=el('div','v4-today-next');row.append(el('span','','公式カレンダーをご確認ください'));
   if(today.calendarUrl){const cal=link('カレンダー ↗',today.calendarUrl,'v4-today-link');cal.target='_blank';cal.rel='noopener noreferrer';row.append(cal);}
   card.append(row);
  }else{
   card.append(el('p','v4-today-date','今日 '+day(today.today,true)));
   const main=el('p','v4-today-main');main.innerHTML=glyph;main.append(el('strong','',today.today.labels.length?today.today.labels.join('・')+'の日':'今日の収集はありません'));card.append(main);
   const row=el('div','v4-today-next');row.append(el('span','',today.next?'次は '+day(today.next,today.next.month!==today.today.month)+' '+today.next.labels.join('・'):'次の収集日は収集日の表でご確認ください'));row.append(link('収集日を見る ›','#trash','v4-today-link'));card.append(row);
   card.append(el('p','v4-today-note','祝日・年末年始は公式カレンダーでご確認ください。'));
  }
  home.append(card);
 }
 if(guide.roomInfo){
  const info=guide.roomInfo;
  const values=[['集合ポストの開錠番号について','ご入居時にお渡しした書類をご確認ください。ご不明な場合は、管理会社までお問い合わせください。'],['宅配ボックス',info.delivery],['Wi-Fi（SSID）',info.ssid],['Wi-Fiパスワード',info.wifiPassword],['駐輪場',info.bicycle]];
  const showDetails=(title,entries)=>modal(title,d=>{if(guide.room)d.append(el('h3','',guide.room+'号室'));let shown=false;for(const [label,value] of entries)if(value){shown=true;d.append(el('p','room-detail-label',label),el('p','room-detail-value',value));}if(!shown)d.append(el('p','','お部屋の詳細情報は登録されていません。'));});
  const room=el('section','v4-room');room.setAttribute('aria-label','お部屋の専用情報');room.append(el('h2','','お部屋の専用情報'));
  const row=el('div','v4-room-heading'),no=el('p','v4-room-number');no.append(el('strong','',guide.room||'お部屋'),el('span','',guide.room?'号室':''));
  const detail=el('button','v4-detail','個別情報を見る ›');detail.type='button';detail.onclick=()=>showDetails('お部屋の専用情報',values);row.append(no,detail);room.append(row);
  const hints=el('div','v4-room-hints');
  for(const [label,symbol,entries] of [['宅配BOX','box',values.slice(1,2)],['Wi-Fi','wifi',values.slice(2,4)]])if(entries.some(([,value])=>value)){
   const item=el('button');item.type='button';item.setAttribute('aria-label',label+'の情報を見る');item.innerHTML=icon(symbol);item.append(el('span','',label),el('span','v4-hint-arrow','›'));item.onclick=()=>showDetails(label,entries);hints.append(item);
  }
  if(hints.childElementCount)room.append(hints);home.append(room);
 }
 const search=el('label','home-search'),symbol=el('span'),copy=el('span','v4-search-copy');symbol.innerHTML=icon('search');const input=el('input');input.id='homeSearch';input.type='search';input.placeholder='何をお探しですか？';input.setAttribute('aria-label','暮らしの情報を検索');input.setAttribute('aria-controls','homeSearchResults');copy.append(input,el('small','','お湯が出ない、ゴミ、解約など'));search.append(symbol,copy);home.append(search);
 const results=el('section','home-results');results.id='homeSearchResults';results.hidden=true;const status=el('p','home-search-status');status.setAttribute('role','status');home.append(status,results);
 const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[\sー−‐-]/g,'').replace(/ごみ/g,'ゴミ');const aliases={trash:'ごみ ゴミ 分別 収集日 引っ越しゴミ 引越しゴミ 引越ゴミ 大量ごみ',internet:'Wi-Fi wifi ネット 接続',gas:'開栓 ガスの使用開始 ガスの停止',heater:'暖房 暖房器具',cancellation:'解約 退去',delivery_box:'宅配BOX 宅配ボックス',key:'鍵 管理 合鍵 返却'};
 const symptoms={
  'gas-smell':'ガスのにおい ガス臭い ガスくさい ガスの臭い ガス漏れ ガスもれ ガスの匂い',
  'gas-trouble':'コンロが点かない コンロがつかない 火がつかない 点火しない ガスコンロ 電池 点火不良',
  'electricity-trouble':'停電時はお部屋のブレーカーを確認する 建物全体が停電したとき 停電 電気つかない 電気がつかない 電気使えない 電気が使えない ブレーカー 部屋が暗い 部屋暗い 暗い 照明 照明がつかない 照明つかない 電灯がつかない 電球が切れた 電球切れた ライトがつかない',
  'no-hot-water':'お湯でない お湯出ない お湯がでない 水しか出ない 給湯器 エラー 給湯器が動かない 給湯器動かない 給湯器のエラー',
  'water-leak':'漏水 水もれ 水漏れ 水が漏れる 水が漏れている 水がもれる',
  'toilet-trouble':'トイレ 詰まり つまる 流れない 水が止まらない 便座 トイレが詰まった トイレ詰まった トイレがつまった トイレが流れない',
  'air-conditioner-trouble':'エアコン 冷えない 暖まらない 動かない 異音 水漏れ エアコンが冷えない エアコンが暖まらない エアコンが動かない',
  'lost-key':'鍵 紛失 なくした 入れない 鍵なくした 鍵を失くした 鍵を無くした カギなくした かぎをなくした 家に入れない',
  'internet-trouble':'Wi-Fi wifi ネット 接続できない つながらない 繋がらない ネットが使えない wifiがつながらない Wi-Fiが繋がらない インターネットが使えない',
  'noise-trouble':'騒音 うるさい 音',
  'other-trouble':'その他 相談 困りごと'
 };
 input.addEventListener('input',()=>{
  const words=input.value.trim().split(/\s+/).map(normalize).filter(Boolean);
  results.replaceChildren();results.hidden=!words.length;status.textContent='';if(!words.length)return;
  const matches=text=>words.every(word=>normalize(text).includes(word));
  const troubleHits=troubleItems.filter(item=>troubleItemAvailable(item,guide)&&matches(item.title+' '+(symptoms[item.route]||'')));
  const hits=Object.entries(guide.sections).filter(([key,s])=>matches(sectionTitle(key,s)+' '+(key==='gas'&&s.blocks?.length ? splitGasGuide(s).preparation.body : key==='electricity'&&s.blocks?.length ? splitElectricityGuide(s).preparation.body : key==='internet'&&s.blocks?.length ? splitInternetGuide(s).preparation.body : key==='key'&&s.blocks?.length ? splitKeyGuide(s).preparation.body : s.body||'')+' '+(aliases[key]||''))&&!troubleHits.some(item=>item.route==='section/'+key));
  const count=troubleHits.length+hits.length;
  status.textContent=count?`${count}件の案内が見つかりました`:'該当する案内がありません。別の言葉でお試しください。';
  if (!count) results.append(link('困ったときの一覧から探す ›', '#trouble'));
  troubleHits.forEach(item=>results.append(link(item.title+' ›','#'+item.route)));
  hits.forEach(([key,s])=>results.append(link(sectionTitle(key,s)+' ›','#section/'+key)));
 });
 const troubleQuick=[['no-hot-water','お湯が\n出ない'],['water-leak','水漏れ'],['lost-key','鍵を\nなくした'],['internet-trouble','ネット\n不通']].filter(([route])=>{const item=troubleItems.find(t=>t.route===route);return item&&troubleItemAvailable(item,guide);});
 if(troubleQuick.length){
  const box=el('section','v4-trouble-quick'),head=el('div','home-section-heading');head.append(el('h2','','困ったとき'),link('すべて見る ›','#trouble','v4-all'));box.append(head);
  const grid=el('div','v4-trouble-grid');for(const [route,title] of troubleQuick){const item=troubleItems.find(t=>t.route===route);const a=link('','#'+route,'v4-trouble-item');const g=el('span','v4-trouble-icon');g.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${troubleShapes[route]}</svg>`;a.append(g,el('strong','',title));grid.append(a);}
  box.append(grid);home.append(box);
 }
 const menuBox=el('section','v4-all-guides'),heading=el('div','home-section-heading');heading.append(el('h2','','すべての案内'));const all=el('button','v4-all','一覧 ›');all.type='button';all.onclick=()=>modal('すべてのご案内',d=>{for(const group of groupedSections(guide.sections)){d.append(el('h3','',group.title));for(const key of group.keys){const a=link(sectionTitle(key,guide.sections[key])+' ›','#section/'+key,'room-guide-link');a.onclick=()=>d.close();d.append(a);}}if(!Object.keys(guide.sections).length)d.append(el('p','','この物件のご案内は準備中です。'));});heading.append(all);menuBox.append(heading);
 const quick=el('nav','quick-menu-grid');quick.setAttribute('aria-label','主要メニュー');for(const [route,title,description,color,symbol] of menus){const a=link('','#'+route,'v4-menu '+color);const glyph=el('span','v4-icon');glyph.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[symbol]}</svg>`;a.append(glyph,el('strong','',title),el('small','',description));quick.append(a);}menuBox.append(quick);home.append(menuBox);
 if(guide.policy?.kurasapoEnabled !== false){const cta=link('',guideHref('/kurasapo/'),'kurasapo-cta'),phone=el('span','v4-phone'),text=el('span','v4-cta-copy');phone.innerHTML=icon('kurasapo');text.append(el('strong','','くらさぽコネクト'),el('small','','管理会社への連絡・アプリの使い方'));cta.append(phone,text,el('span','v4-chevron','›'));home.append(cta);}main.append(home);

}
