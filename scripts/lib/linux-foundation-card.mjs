// Card-scoped validation for authored Academy HTML; no sanitised HTML is generated.
const logo = "/assets/partners/the-linux-foundation-education.png";

function invariant(condition,message){if(!condition)throw new Error(message);}

function isSpace(ch){return ch===' '||ch==='\t'||ch==='\n'||ch==='\r'||ch==='\f';}

function isTagName(ch){return typeof ch==='string'&&/^[A-Za-z0-9:-]$/.test(ch);}

function* htmlTokens(markup){
  let cursor=0;
  // Consume comments and raw-text elements as indivisible tokens. Never
  // remove them and reparse the resulting concatenation as HTML.
  while(cursor<markup.length){
    const start=markup.indexOf('<',cursor);
    if(start<0)return;
    cursor=start+1;
    if(markup.startsWith('<!--',start)){
      const end=markup.indexOf('-->',start+4);
      invariant(end>=0,'Unterminated HTML comment');
      cursor=end+3;continue;
    }
    if(markup[cursor]==='!'||markup[cursor]==='?'){
      const end=markup.indexOf('>',cursor);
      invariant(end>=0,'Unterminated HTML declaration');
      cursor=end+1;continue;
    }
    const closing=markup[cursor]==='/';
    if(closing)cursor++;
    if(!isTagName(markup[cursor]))continue;
    const nameStart=cursor;
    while(isTagName(markup[cursor]))cursor++;
    const name=markup.slice(nameStart,cursor).toLowerCase();
    const attrs=new Map();
    while(cursor<markup.length){
      while(isSpace(markup[cursor]))cursor++;
      if(markup[cursor]==='>')break;
      if(markup[cursor]==='/'&&markup[cursor+1]==='>'){cursor++;break;}
      const from=cursor;
      while(cursor<markup.length&&!isSpace(markup[cursor])&&!['=','>','/'].includes(markup[cursor]))cursor++;
      invariant(cursor>from,'Malformed HTML attribute in '+name);
      const key=markup.slice(from,cursor).toLowerCase();
      while(isSpace(markup[cursor]))cursor++;
      let value='';
      if(markup[cursor]==='='){
        cursor++;
        while(isSpace(markup[cursor]))cursor++;
        const quote=markup[cursor];
        if(quote==='"'||quote==="'"){
          const end=markup.indexOf(quote,cursor+1);
          invariant(end>=0,'Unterminated HTML attribute');
          value=markup.slice(cursor+1,end);cursor=end+1;
        }else{
          const valueStart=cursor;
          while(cursor<markup.length&&!isSpace(markup[cursor])&&markup[cursor]!=='>')cursor++;
          value=markup.slice(valueStart,cursor);
        }
      }
      if(!attrs.has(key))attrs.set(key,value);
    }
    invariant(markup[cursor]==='>','Unterminated HTML tag');
    cursor++;
    if(!closing&&['script','style','title','textarea'].includes(name)){
      const rawEnd=/<\/(script|style|title|textarea)\s*>/gi;
      rawEnd.lastIndex=cursor;
      let match;
      do{match=rawEnd.exec(markup);}while(match&&match[1].toLowerCase()!==name);
      invariant(match,'Unterminated HTML raw-text element: '+name);
      cursor=rawEnd.lastIndex;continue;
    }
    yield {name,closing,attrs};
  }
}

export function validateLinuxFoundationCard(markup,surface){
  const homepage=surface==='homepage';
  const target=homepage?'a':'article';
  const key=homepage?'href':'id';
  const expected=homepage?'/partners/#linux-foundation':'linux-foundation';
  let matches=0,active=false,depth=0,templateDepth=0,images=0;
  const links=[];
  for(const {name,closing,attrs} of htmlTokens(markup)){
    if(name==='template'){templateDepth+=closing?-1:1;invariant(templateDepth>=0,surface+': unexpected template end');continue;}
    if(templateDepth)continue;
    if(name===target){
      if(!closing&&attrs.get(key)===expected){
        invariant(!active,surface+': nested Linux Foundation card');
        invariant(!(attrs.get('class')||'').split(/\s+/).includes('swa-partner__nameplate'),surface+': legacy nameplate on selected card');
        matches++;active=true;depth=1;images=0;continue;
      }
      if(active){
        depth+=closing?-1:1;
        if(depth===0){invariant(images===1,surface+': expected one artwork image');active=false;}
      }
    }
    if(!active||closing)continue;
    invariant(!(attrs.get('class')||'').split(/\s+/).includes('swa-partner__nameplate'),surface+': legacy nameplate remains');
    if(name==='a')links.push(attrs.get('href')||'');
    if(name==='img'){
      images++;
      invariant(attrs.get('src')===logo,surface+': incorrect artwork');
      invariant((attrs.get('alt')||'').trim(),surface+': missing artwork alt text');
    }
  }
  invariant(!active&&matches===1,surface+': expected exactly one closed Linux Foundation card');
  return links;
}

export function validateLinuxFoundationResourceLinks(markup){
  const links=validateLinuxFoundationCard(markup,'partners page');
  const expected=['https://training.linuxfoundation.org/learning-paths/','https://training.linuxfoundation.org/certification-catalog/'];
  invariant(links.length===expected.length&&expected.every((link,i)=>links[i]===link),'Linux Foundation resource links must match the approved HTTPS destinations exactly');
}
