import {Ribbons} from '@/components/layout/ribbons';
import {CodeTools} from './code-tools';
import {Suspense} from 'react';
import DocumentationLoading from '../loading';
import {connection} from 'next/server';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {SESSION_COOKIE,authorizedSession} from '@/lib/auth';
import {DocumentationHeader} from '../documentation-header';
import {DocumentationDownload} from '../documentation-download';
import {DocumentationVersions} from '../documentation-versions';
import {contents,technicalHtml} from './content';
export const metadata={title:'Technical documentation',robots:{index:false,follow:false}};
export default function TechnicalDocumentation(){
 return <Suspense fallback={<DocumentationLoading/>}><AuthenticatedTechnicalDocumentation/></Suspense>;
}
async function AuthenticatedTechnicalDocumentation(){
 await connection();
 if(!await authorizedSession((await cookies()).get(SESSION_COOKIE)?.value))redirect('/login?next=/documentation/technical');
 return <main className="workspace-docs docs-guide technical-guide"><DocumentationHeader contents={contents} descriptions={["Run, resume and track manual backfills","Queues, workers and regional crawl windows","Deploy, verify and recover the AWS workflow"]}/><div className="docs-layout"><nav className="docs-navigation" aria-label="Technical documentation contents"><span>Technical guide</span>{contents.map(([id,label])=><a href={'#'+id} key={id}>{label}</a>)}</nav><article className="docs-article"><DocumentationVersions technical/><header className="docs-hero"><Ribbons/><span className="docs-eyebrow">Technical documentation &middot; Team access</span><h1>Instagram post <em>embeddings</em></h1><p>Technical setup and operations for Manual and Lambda.</p></header><div dangerouslySetInnerHTML={{__html:technicalHtml}}/></article></div><CodeTools/><DocumentationDownload technical/></main>;
}
