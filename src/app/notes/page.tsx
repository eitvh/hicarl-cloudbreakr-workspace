import {cookies} from 'next/headers';
import {connection} from 'next/server';
import {Suspense} from 'react';
import {SESSION_COOKIE,readSession} from '@/lib/auth';
import {NotesEditor} from './notes-editor';
import {LibraryLoading} from './library-loading';
import './notebook.css';
import './library-tools.css';
import './library-motion.css';
import './vault.css';

async function AccountNotes(){
  await connection();
  const session=readSession((await cookies()).get(SESSION_COOKIE)?.value);
  return session ? <NotesEditor key={session.sub} username={session.sub}/> : null;
}

export const metadata={title:'Personal library'};
export default function Notes(){
  return <main className="dash-shell"><div className="dash-workspace notebook">
    <Suspense fallback={<LibraryLoading/>}><AccountNotes/></Suspense>
  </div></main>;
}
