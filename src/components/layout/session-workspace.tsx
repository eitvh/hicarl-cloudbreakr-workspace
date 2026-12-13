import {connection} from 'next/server';
import {cookies} from 'next/headers';
import {SESSION_COOKIE,SESSION_SECONDS,readSession} from '@/lib/auth';
import {WorkspaceShell} from './workspace-shell';
export async function SessionWorkspace({children}:{children:React.ReactNode}){
 await connection();
 const token=(await cookies()).get(SESSION_COOKIE)?.value;
 const session=readSession(token);
 return <WorkspaceShell authenticated={!!session} displayName={session?.name} picture={session?.picture}
   signedInAt={session ? (session.exp-SESSION_SECONDS)*1000 : undefined}
   username={session?.email ?? ''}>{children}</WorkspaceShell>;
}
