import { NextResponse } from 'next/server';
export const revalidate=300;
export async function GET(_req:Request,{params}:{params:Promise<{owner:string}>}){
 const {owner}=await params;
 if(!/^[\w-]{1,39}$/.test(owner)) return NextResponse.json({error:'Invalid GitHub username'},{status:400});
 const pageParam=new URL(_req.url).searchParams.get('page');
 const page=Number(pageParam||'1');
 if(!Number.isInteger(page)||page<1||page>100)return NextResponse.json({error:'Page must be between 1 and 100'},{status:400});
 const headers:HeadersInit={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(process.env.GITHUB_TOKEN) headers.Authorization=`Bearer ${process.env.GITHUB_TOKEN}`;
 let r:Response;
 try{r=await fetch(`https://api.github.com/users/${encodeURIComponent(owner)}/repos?sort=updated&per_page=100&page=${page}&type=owner`,{headers,next:{revalidate:300}})}catch{return NextResponse.json({error:'GitHub could not be reached. Please try again.'},{status:502})}
 if(!r.ok)return NextResponse.json({error:r.status===404?'GitHub user not found':r.status===403?'GitHub rate limit reached. Add GITHUB_TOKEN to enable higher limits.':'Could not fetch repositories.'},{status:r.status});
 const repos=await r.json();
 return NextResponse.json({repos:repos.filter((x:any)=>!x.private&&!x.fork&&!x.archived),page,hasMore:repos.length===100});
}
