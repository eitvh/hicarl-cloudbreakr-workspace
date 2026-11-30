import {Badge} from '@/components/ui/badge';
import {TriangleAlert} from 'lucide-react';
export function RunStatus({value}:{value:unknown}){
 const status=String(value||'').toLowerCase();
 if(!status||status==='unknown')return <Badge variant="outline">Status unavailable</Badge>;
 const warning=status==='completed_with_errors';
 const style=status==='completed'||warning?'api-success':status==='failed'?'api-failure':status==='running'?'mysql-running':status==='interrupted'||status==='cancelled'?'run-status-neutral':'api-started';
 return <Badge variant="outline" className={style}>{warning&&<TriangleAlert size={12} className="run-status-warning" aria-label="Recorded errors"/>}{status.replaceAll('_',' ')}</Badge>;
}
