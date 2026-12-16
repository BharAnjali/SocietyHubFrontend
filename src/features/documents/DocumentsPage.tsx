import { PageHeader, Panel } from '../../components/ui/Layout';
import { useAccess } from '../../contexts/AccessContext';
import { DocumentList } from './DocumentList';

export function DocumentsPage() {
  const { can } = useAccess();
  const office = can('documents.view', 'ALL');
  return (
    <>
      <PageHeader
        title="Documents"
        description={office ? 'Society records and flat documents, each visible only to the people allowed to see it.' : 'Society documents shared with members, and your own flat’s documents.'}
      />
      <Panel>
        <DocumentList uploadFor={{ entityType: office ? 'SOCIETY' : 'FLAT' }} />
      </Panel>
    </>
  );
}
