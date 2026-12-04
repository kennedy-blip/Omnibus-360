import { NextResponse } from 'next/server';
export const revalidate=300;
export async function GET(_req:Request,{params}:{params:Promise<{owner:string;name:string}>}){
 const {owner,name}=await params;
 const requestUrl=new URL(_req.url);
 const filePath=requestUrl.searchParams.get('path');
 if(!/^[\w.-]{1,100}$/.test(owner)||!/^[\w.-]{1,100}$/.test(name))return NextResponse.json({error:'Invalid repository path'},{status:400});
 const headers:HeadersInit={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(process.env.GITHUB_TOKEN)headers.Authorization=`Bearer ${process.env.GITHUB_TOKEN}`;
 const base=`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
 if(filePath!==null){
  if(filePath.length>500||filePath.split('/').some(part=>!part||part==='.'||part==='..'))return NextResponse.json({error:'Invalid file path'},{status:400});
  const contentsUrl=`${base}/contents/${filePath.split('/').map(encodeURIComponent).join('/')}`;
  let fileRes:Response;
  try{fileRes=await fetch(contentsUrl,{headers,next:{revalidate:300}})}catch{return NextResponse.json({error:'GitHub could not be reached. Please try again.'},{status:502})}
  if(!fileRes.ok)return NextResponse.json({error:fileRes.status===404?'File not found':'Could not fetch file'},{status:fileRes.status});
  const file=await fileRes.json();
  if(file.type!=='file'||!file.content)return NextResponse.json({error:'This path is not a supported file'},{status:400});
  return NextResponse.json({path:file.path,content:Buffer.from(file.content,'base64').toString('utf8'),encoding:file.encoding,size:file.size});
 }
 let repoRes:Response,readmeRes:Response,languagesRes:Response,commitRes:Response;
 try{[repoRes,readmeRes,languagesRes,commitRes]=await Promise.all([
  fetch(base,{headers,next:{revalidate:300}}),
  fetch(`${base}/readme`,{headers,next:{revalidate:300}}),
  fetch(`${base}/languages`,{headers,next:{revalidate:300}}),
  fetch(`${base}/commits?per_page=1`,{headers,next:{revalidate:300}}),
 ])}catch{return NextResponse.json({error:'GitHub could not be reached. Please try again.'},{status:502})}
 if(!repoRes.ok)return NextResponse.json({error:repoRes.status===404?'Repository not found':repoRes.status===403?'GitHub rate limit reached. Add GITHUB_TOKEN to enable higher limits.':'GitHub API request failed'},{status:repoRes.status});
 const repo=await repoRes.json();
 if(repo.private)return NextResponse.json({error:'Only public repositories are supported.'},{status:404});
 let readme='';
 if(readmeRes.ok){const data=await readmeRes.json();if(data.content)readme=Buffer.from(data.content,'base64').toString('utf8')}
 const languages=languagesRes.ok?await languagesRes.json():{};
 const commits=commitRes.ok?await commitRes.json():[];
 const latestCommit=Array.isArray(commits)&&commits.length?commits[0]:null;
 // Use the Contents API depth-by-depth instead of recursive Git Trees: large monorepos can return >2 MB trees.
 let files:string[]=[],rootEntries:any[]=[];
 try{
  const rootRes=await fetch(`${base}/contents?ref=${encodeURIComponent(repo.default_branch)}`,{headers,next:{revalidate:300}});
  if(rootRes.ok){
   const root=await rootRes.json();
   rootEntries=Array.isArray(root)?root:[];
   files=rootEntries.filter((x:any)=>x.type==='file').map((x:any)=>x.path);
   const allDirs=rootEntries.filter((x:any)=>x.type==='dir');
   const dirs=[...allDirs.filter((x:any)=>x.name==='docs'||x.name==='doc'),...allDirs.filter((x:any)=>x.name!=='docs'&&x.name!=='doc')].slice(0,4);
   const childLists=await Promise.all(dirs.map(async(dir:any)=>{try{const r=await fetch(`${base}/contents/${dir.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(repo.default_branch)}`,{headers,next:{revalidate:300}});if(!r.ok)return [];const d=await r.json();return Array.isArray(d)?d.filter((x:any)=>x.type==='file').map((x:any)=>x.path):[]}catch{return []}}));
   files=[...files,...childLists.flat()].slice(0,120);
  }
 }catch{/* Metadata and README remain useful when the tree endpoint is unavailable. */}
 // Read common manifests as repository data, not guesses. Only parse bounded, root-level files.
 const manifestNames=['package.json','pyproject.toml','requirements.txt','Pipfile','Cargo.toml','go.mod','pom.xml','Gemfile','composer.json'];
 const existingManifests=rootEntries.filter((x:any)=>x.type==='file'&&manifestNames.includes(x.name)).slice(0,5);
 const manifests:Record<string,string>={};
 await Promise.all(existingManifests.map(async(file:any)=>{try{const r=await fetch(`${base}/contents/${encodeURIComponent(file.name)}?ref=${encodeURIComponent(repo.default_branch)}`,{headers,next:{revalidate:300}});if(r.ok){const d=await r.json();if(d.content)manifests[file.name]=Buffer.from(d.content,'base64').toString('utf8').slice(0,30000)}}catch{}}));
 let packageInfo:any={};
 try{if(manifests['package.json'])packageInfo=JSON.parse(manifests['package.json'])}catch{}
 const languageList=Object.entries(languages as Record<string,number>).sort((a,b)=>b[1]-a[1]).map(([name,bytes])=>({name,bytes}));
 const manifestDescription=packageInfo.description||'';
 const purpose=repo.description||manifestDescription||'';
 const dependencyNames=Object.keys({...packageInfo.dependencies,...packageInfo.devDependencies});
 const stackSignals:string[]=[];
 if(dependencyNames.some(x=>x==='next'))stackSignals.push('Next.js');
 else if(dependencyNames.some(x=>x==='vite'))stackSignals.push('Vite');
 if(dependencyNames.some(x=>x==='react'||x==='react-dom'))stackSignals.push('React');
 if(dependencyNames.some(x=>x==='vue'))stackSignals.push('Vue');
 if(dependencyNames.some(x=>x==='svelte'))stackSignals.push('Svelte');
 if(dependencyNames.some(x=>x==='express'||x==='fastify'||x==='hono'))stackSignals.push('Node.js backend');
 if(manifests['pyproject.toml']||manifests['requirements.txt'])stackSignals.push('Python');
 if(manifests['go.mod'])stackSignals.push('Go');
 if(manifests['Cargo.toml'])stackSignals.push('Rust');
 if(languageList.some(x=>x.name==='TypeScript')&&!stackSignals.includes('TypeScript'))stackSignals.push('TypeScript');
 const nameHint=/showcase|portfolio|landing|website|webapp|dashboard|calculator|game|bot|api|cli/i.exec(repo.name)?.[0]?.toLowerCase();
 const inferredProfile=stackSignals.length?stackSignals.join(' + '):repo.language||'unknown technology';
 const identity=purpose?purpose:nameHint?`The repository name suggests a ${nameHint} project. Its detected technical profile is ${inferredProfile}. This is a cautious inference from the name and repository files, not a maintainer-provided description.`:`No project purpose is stated in GitHub metadata. Detected technical profile: ${inferredProfile}; this describes the stack signals, not the app's actual features.`;
 const rootNames=rootEntries.slice(0,24).map((x:any)=>`${x.type==='dir'?'📁':'📄'} ${x.name}`);
 const packageDeps=dependencyNames.slice(0,18);
 const docsFiles=files.filter((x:string)=>x.split('/').some(p=>p==='docs'||p==='doc')&&/\.mdx?$/i.test(x)).slice(0,12);
 const topicText=(repo.topics||[]).length?(repo.topics as string[]).map((x:string)=>`\`${x}\``).join(', '):'No GitHub topics are set.';
 const languageText=languageList.length?languageList.map(x=>`- ${x.name} — ${x.bytes.toLocaleString()} bytes`).join('\n'):'GitHub has no language statistics for this repository.';
 const manifestText=Object.keys(manifests).length?Object.keys(manifests).map(x=>`- \`${x}\` found at the repository root`).join('\n'):'No supported root-level package manifest was detected.';
 const scripts=packageInfo.scripts&&typeof packageInfo.scripts==='object'?Object.entries(packageInfo.scripts).map(([name,cmd])=>`- \`npm run ${name}\` — \`${String(cmd)}\``).join('\n'):'No npm scripts were declared.';
 let quickstart='This repository does not expose a recognized root-level setup manifest. Read the source and author documentation before running commands.';
 if(manifests['package.json']){
  const pm=packageInfo.packageManager?.startsWith('pnpm')?'pnpm':packageInfo.packageManager?.startsWith('yarn')?'yarn':'npm';
  const install=pm==='npm'?'npm install':`${pm} install`;
  const run=packageInfo.scripts?.dev?(pm==='npm'?'npm run dev':`${pm} dev`):packageInfo.scripts?.start?(pm==='npm'?'npm start':`${pm} start`):'# Check the available scripts below';
  quickstart=`\`\`\`bash\n${install}\n${run}\n\`\`\``;
 }
 else if(manifests['requirements.txt'])quickstart='```bash\npython -m venv .venv\n. .venv/bin/activate\npip install -r requirements.txt\n```';
 else if(manifests['pyproject.toml'])quickstart='```bash\npython -m venv .venv\n. .venv/bin/activate\npip install -e .\n```';
 else if(manifests['go.mod'])quickstart='```bash\ngo mod download\ngo build ./...\n```';
 else if(manifests['Cargo.toml'])quickstart='```bash\ncargo build\ncargo test\n```';
 const lastMessage=latestCommit?.commit?.message?.split('\n')[0];
 const guide=`# ${repo.full_name}: repository guide

> **Generated from live GitHub repository data.** This is an evidence-based guide, not documentation written or verified by the repository maintainers. Commands are suggested from detected manifests; review them before running.

## What this project is

${identity}

${repo.description?'This summary is the repository owner’s published GitHub description.':manifestDescription?'This summary comes from the root package manifest.':'No authored project description was found; the profile above is a limited inference from repository name, manifests, and language signals.'}

## Detected technical profile

${stackSignals.length?stackSignals.map(x=>`- ${x}`).join('\n'):'No framework could be identified from supported root manifests.'}

${packageDeps.length?`Direct package dependencies found: ${packageDeps.join(', ')}.`:'No npm package dependencies were detected.'}

## At a glance

- **Primary language:** ${repo.language||'Not specified'}
- **Default branch:** \`${repo.default_branch}\`
- **Stars / forks:** ${repo.stargazers_count} / ${repo.forks_count}
- **Last repository update:** ${new Date(repo.updated_at).toISOString().slice(0,10)}
- **Topics:** ${topicText}
${lastMessage?`- **Latest commit:** ${lastMessage}`:''}

## Detected languages

${languageText}

## Setup signals

${manifestText}

### Suggested first steps

${quickstart}

### Declared npm scripts

${scripts}

## Repository structure (top level)

${rootNames.length?rootNames.map(x=>`- ${x}`).join('\n'):'GitHub did not return a root directory listing.'}

Browse the real file tree in the **Files** panel. ${docsFiles.length?`Discovered Markdown documentation: ${docsFiles.join(', ')}.`:'No Markdown files under a root-level docs folder were found in the inspected file tree.'} ${readme?'The repository also provides an author-written README in the README tab.':'No README was found by GitHub; use this generated guide as a starting point and inspect source files for authoritative behavior.'}
`;
 let previewUrl:string|null=null;
 if(typeof repo.homepage==='string'&&repo.homepage.trim()){
  try{const candidate=new URL(repo.homepage);if(candidate.protocol==='https:'||candidate.protocol==='http:')previewUrl=candidate.toString()}catch{}
 }
 if(!previewUrl&&repo.has_pages===true){previewUrl=repo.name===`${owner}.github.io`?`https://${owner}.github.io/`:`https://${owner}.github.io/${repo.name}/`}
 if(!previewUrl){const renderUrl=(readme.match(/https?:[^\s)\]]+/gi)||[]).map((x:string)=>x.replace(/[.,;]+$/,'')).find((x:string)=>{try{return new URL(x).hostname.endsWith('.onrender.com')}catch{return false}});if(renderUrl){try{const candidate=new URL(renderUrl);if(candidate.protocol==='https:')previewUrl=candidate.toString()}catch{}}}
 return NextResponse.json({repo,readme,files,previewUrl,guide,languages:languageList,latestCommit,renderConfigured:rootEntries.some((x:any)=>x.type==='file'&&x.name==='render.yaml')});
}
