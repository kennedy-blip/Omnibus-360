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
 let repoRes:Response,readmeRes:Response;
 try{[repoRes,readmeRes]=await Promise.all([fetch(base,{headers,next:{revalidate:300}}),fetch(`${base}/readme`,{headers,next:{revalidate:300}})])}catch{return NextResponse.json({error:'GitHub could not be reached. Please try again.'},{status:502})}
 if(!repoRes.ok)return NextResponse.json({error:repoRes.status===404?'Repository not found':repoRes.status===403?'GitHub rate limit reached. Add GITHUB_TOKEN to enable higher limits.':'GitHub API request failed'},{status:repoRes.status});
 const repo=await repoRes.json();let readme='';
 if(readmeRes.ok){const data=await readmeRes.json();if(data.content)readme=Buffer.from(data.content,'base64').toString('utf8')}
 // Use Contents API depth-by-depth instead of recursive Git Trees: large monorepos can return >2 MB trees.
 let files:string[]=[];
 try{
  const rootRes=await fetch(`${base}/contents?ref=${encodeURIComponent(repo.default_branch)}`,{headers,next:{revalidate:300}});
  if(rootRes.ok){
   const root=await rootRes.json();
   const roots=Array.isArray(root)?root:[];
   files=roots.filter((x:any)=>x.type==='file').map((x:any)=>x.path);
   const dirs=roots.filter((x:any)=>x.type==='dir').slice(0,8);
   const childLists=await Promise.all(dirs.map(async(dir:any)=>{try{const r=await fetch(`${base}/contents/${dir.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(repo.default_branch)}`,{headers,next:{revalidate:300}});if(!r.ok)return [];const d=await r.json();return Array.isArray(d)?d.filter((x:any)=>x.type==='file').map((x:any)=>x.path):[]}catch{return []}}));
   files=[...files,...childLists.flat()].slice(0,120);
  }
 }catch{/* Metadata and README remain useful when the tree endpoint is unavailable. */}
 let previewUrl:string|null=null;
 if(typeof repo.homepage==='string'&&repo.homepage.trim()){
  try{const candidate=new URL(repo.homepage);if(candidate.protocol==='https:'||candidate.protocol==='http:')previewUrl=candidate.toString()}catch{}
 }
 if(!previewUrl&&repo.has_pages===true){previewUrl=repo.name===`${owner}.github.io`?`https://${owner}.github.io/`:`https://${owner}.github.io/${repo.name}/`}
 return NextResponse.json({repo,readme,files,previewUrl});
}
