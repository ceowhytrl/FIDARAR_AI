import { useState } from 'react';
import { skipToken } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TrendingUp } from 'lucide-react';
import { trpc } from '@/lib/trpc';

/**
 * API usage analytics, using the real server shapes:
 * - getTrendAnalysis -> { endpoint, period, granularity, metrics[], summary }
 * - getCostAnalysis  -> { period, totalCost, costByEndpoint, costByDay, costPerRequest, forecast }
 */
export function AnalyticsCharts() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<'day' | 'week' | 'month'>('week');
  const days = timeRange === 'day' ? 1 : timeRange === 'week' ? 7 : 30;
  const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const { data: endpoints } = trpc.apiUsageAnalytics.getAllEndpoints.useQuery();

  const { data: trendData } = trpc.apiUsageAnalytics.getTrendAnalysis.useQuery(
    selectedEndpoint
      ? {
          endpoint: selectedEndpoint,
          from,
          to: new Date(),
          granularity: timeRange === 'day' ? ('hour' as const) : ('day' as const),
        }
      : skipToken
  );

  const { data: costData } = trpc.apiUsageAnalytics.getCostAnalysis.useQuery({
    from,
    to: new Date(),
  });

  const metrics = trendData?.metrics ?? [];
  const totalErrors = metrics.reduce((sum, m) => sum + m.errors, 0);
  const avgErrors = metrics.length > 0 ? totalErrors / metrics.length : 0;
  const dailyCosts = costData ? Object.values(costData.costByDay) : [];
  const maxDailyCost = dailyCosts.length > 0 ? Math.max(...dailyCosts) : 0;

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5" />
          <h2 className="text-2xl font-bold">API বিশ্লেষণ</h2>
        </div>
        <div className="flex gap-2">
          <Button variant={timeRange === 'day' ? 'default' : 'outline'} onClick={() => setTimeRange('day')}>দিন</Button>
          <Button variant={timeRange === 'week' ? 'default' : 'outline'} onClick={() => setTimeRange('week')}>সপ্তাহ</Button>
          <Button variant={timeRange === 'month' ? 'default' : 'outline'} onClick={() => setTimeRange('month')}>মাস</Button>
        </div>
      </div>

      {endpoints && endpoints.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">এন্ডপয়েন্ট নির্বাচন করুন</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {endpoints.map((endpoint: string) => (
                <Button key={endpoint} variant={selectedEndpoint === endpoint ? 'default' : 'outline'} size="sm" onClick={() => setSelectedEndpoint(endpoint)} className="text-xs">
                  {endpoint.split('/').pop()}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {selectedEndpoint && trendData && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">সাফল্যের হার</CardTitle><CardDescription>{selectedEndpoint}</CardDescription></CardHeader>
            <CardContent><div className="flex items-center justify-center h-32"><div className="text-center">
              <div className="text-3xl font-bold text-green-600">{trendData.summary.successRate.toFixed(2)}%</div>
              <p className="text-sm text-gray-500">সফল অনুরোধ</p>
            </div></div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">গড় লেটেন্সি</CardTitle><CardDescription>{selectedEndpoint}</CardDescription></CardHeader>
            <CardContent><div className="flex items-center justify-center h-32"><div className="text-center">
              <div className="text-3xl font-bold text-blue-600">{trendData.summary.avgLatency.toFixed(0)}ms</div>
              <p className="text-sm text-gray-500">মিলিসেকেন্ডে</p>
            </div></div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">ত্রুটির হার</CardTitle><CardDescription>{selectedEndpoint}</CardDescription></CardHeader>
            <CardContent><div className="flex items-center justify-center h-32"><div className="text-center">
              <div className="text-3xl font-bold text-red-600">{avgErrors.toFixed(2)}</div>
              <p className="text-sm text-gray-500">গড় ত্রুটি</p>
            </div></div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">মোট অনুরোধ</CardTitle><CardDescription>{selectedEndpoint}</CardDescription></CardHeader>
            <CardContent><div className="flex items-center justify-center h-32"><div className="text-center">
              <div className="text-3xl font-bold text-purple-600">{trendData.summary.totalRequests}</div>
              <p className="text-sm text-gray-500">সময়কালে</p>
            </div></div></CardContent>
          </Card>
        </div>
      )}

      {costData && (
        <Card>
          <CardHeader><CardTitle className="text-base">খরচ বিশ্লেষণ</CardTitle><CardDescription>API ব্যবহারের খরচ</CardDescription></CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><p className="text-sm text-gray-500">মোট খরচ</p><p className="text-2xl font-bold">${costData.totalCost.toFixed(2)}</p></div>
              <div><p className="text-sm text-gray-500">গড় খরচ/অনুরোধ</p><p className="text-2xl font-bold">${costData.costPerRequest.toFixed(4)}</p></div>
              <div><p className="text-sm text-gray-500">সর্বোচ্চ খরচের দিন</p><p className="text-2xl font-bold">${maxDailyCost.toFixed(2)}</p></div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
