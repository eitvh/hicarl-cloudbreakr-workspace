import {cookies} from 'next/headers';
import {connection} from 'next/server';
import {Suspense} from 'react';
import {SESSION_COOKIE,readSession} from '@/lib/auth';
async function AccountNotes(){
 await connection();
 const token=(await cookies()).get(SESSION_COOKIE)?.value;
 const session=readSession(token);
 return session ? <NotesEditor username={session.sub}/> : null;
}
﻿import {WorkspaceHeader} from '@/components/layout/workspace-header';
import {NotesEditor} from './notes-editor';
import {NotebookPen} from 'lucide-react';
export const metadata={title:'Notes'};
export default function Notes(){return <main className="notes-page"><header className="pipeline-header"><WorkspaceHeader>{null}</WorkspaceHeader></header><section className="notes-workspace"><header className="notes-page-heading"><span className="notes-app-icon"><NotebookPen size={25}/></span><div><h1>Notes</h1><p>Ideas, reminders, and things to follow up.</p></div></header><Suspense fallback={null}><AccountNotes/></Suspense></section></main>}
