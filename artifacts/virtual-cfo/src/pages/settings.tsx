import {Link} from 'wouter';
import {GoogleAdsSettings} from '@/components/GoogleAdsSettings';
import {MetaSpendConnectionStatus} from '@/components/MetaSpendConnectionStatus';
import {AppLayout} from '@/components/layout/AppLayout';
import {ShopifyConnectionStatus} from '@/components/ShopifyConnectionStatus';
import {XeroMerchantEvidenceStatus} from '@/components/XeroMerchantEvidenceStatus';
import {XeroStagingDiscovery} from '@/components/XeroStagingDiscovery';
export default function Settings(){return <AppLayout showMonitoring={false}><div className="max-w-4xl mx-auto space-y-6"><h1 className="text-3xl font-bold tracking-tight">Settings</h1><ShopifyConnectionStatus/><XeroMerchantEvidenceStatus/><XeroStagingDiscovery/>{import.meta.env.VITE_XERO_SUMMARY_MAPPING_ENABLED==='true'&&<Link href="/settings/xero/mapping" className="block text-sm underline">Review Xero P&amp;L mapping</Link>}{import.meta.env.VITE_META_CONNECTION_UI_ENABLED==='true'&&<MetaSpendConnectionStatus/>}<GoogleAdsSettings/><section className="rounded-2xl border bg-card p-6"><h2 className="text-lg font-semibold">Other settings</h2><p className="mt-2 text-muted-foreground">Company profile, team and billing settings are not connected yet.</p></section></div></AppLayout>;}
