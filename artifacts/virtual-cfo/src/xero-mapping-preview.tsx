import { createRoot } from 'react-dom/client';
import XeroMappingConnected from './pages/xero-mapping-connected';
import {fixturePort,fixtureScope,fixtureCodes} from './lib/xeroMappingLocalFixture';
import './index.css';
createRoot(document.getElementById('root')!).render(<XeroMappingConnected port={fixturePort} scope={fixtureScope} codes={fixtureCodes} />);
