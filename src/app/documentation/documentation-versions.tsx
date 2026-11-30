import Link from 'next/link';
import {BookOpen,LockKeyhole} from 'lucide-react';
export function DocumentationVersions({technical=false}:{technical?:boolean}){return <nav className="docs-version-switch" aria-label="Documentation version"><Link href="/documentation" aria-current={!technical?'page':undefined}><BookOpen size={15}/>General guide</Link><Link href="/documentation/technical" prefetch={false} aria-current={technical?'page':undefined}><LockKeyhole size={15}/>Technical guide</Link></nav>}
