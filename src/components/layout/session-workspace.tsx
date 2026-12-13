import {connection} from 'next/server';
import {cookies} from 'next/headers';
import {SESSION_COOKIE,readSession} from '@/lib/auth';
import {WorkspaceShell} from './workspace-shell';
export async function SessionWorkspace({children}:{children:React.ReactNode}){
 await connection();
 const token=(await cookies()).get(SESSION_COOKIE)?.value;
 const session=readSession(token);
 return <WorkspaceShell authenticated={!!session} username={session?.email ?? ''}>{children}</WorkspaceShell>;
}
