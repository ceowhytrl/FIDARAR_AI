import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Users, TrendingUp, AlertTriangle, Activity, Download, Loader2, ShieldAlert } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { AIAnalyticsDashboard } from "@/components/AIAnalyticsDashboard";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";

/**
 * Admin dashboard. Access is decided by the real signed-in user
 * (useAuth -> auth.me); analytics queries only run for admins and the
 * server also enforces adminProcedure. All numbers come from the
 * analytics router — no sample or random data.
 */
export default function AdminDashboard() {
  const { user, loading } = useAuth();
  const isAdmin = user?.role === "admin";

  const analyticsQuery = trpc.analytics.getAllAnalytics.useQuery(
    { limit: 100, offset: 0 },
    { enabled: isAdmin, retry: false }
  );
  const statsQuery = trpc.analytics.getStatistics.useQuery(undefined, {
    enabled: isAdmin,
    retry: false,
  });
  const churnQuery = trpc.analytics.getChurnRiskUsers.useQuery(undefined, {
    enabled: isAdmin,
    retry: false,
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 p-6">
        <Card className="w-full max-w-md bg-slate-800 border-slate-700">
          <CardHeader className="text-center">
            <ShieldAlert className="w-10 h-10 mx-auto text-amber-400 mb-2" />
            <CardTitle className="text-white">Admin access required</CardTitle>
            <CardDescription className="text-slate-400">
              {user
                ? "Your account does not have admin access, so this page cannot be shown."
                : "Please sign in with an admin account to view this page."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!user && (
              <Button asChild className="w-full">
                <Link href="/login">Sign in</Link>
              </Button>
            )}
            <Button asChild variant="outline" className="w-full text-slate-200">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const stats = statsQuery.data;
  const analytics = analyticsQuery.data ?? [];
  const churnUsers = churnQuery.data ?? [];
  const topUsers = [...analytics]
    .sort((a, b) => parseFloat(b.engagementScore || "0") - parseFloat(a.engagementScore || "0"))
    .slice(0, 5);
  const dataError = statsQuery.isError || analyticsQuery.isError || churnQuery.isError;
  const dataLoading = statsQuery.isLoading || analyticsQuery.isLoading || churnQuery.isLoading;

  const handleExport = () => {
    const timestamp = new Date().toISOString().split("T")[0];
    const data = {
      exportedAt: new Date().toISOString(),
      statistics: stats ?? null,
      analytics,
      churnRiskUsers: churnUsers,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fidarar-ai-admin-report-${timestamp}.json`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const statCards = [
    {
      title: "Tracked users",
      value: stats ? String(stats.totalUsers) : "—",
      detail: stats ? `Power users: ${stats.powerUsers} · New: ${stats.newUsers}` : "",
      icon: Users,
      color: "text-blue-400",
    },
    {
      title: "Average engagement",
      value: stats ? `${stats.averageEngagementScore.toFixed(1)}%` : "—",
      detail: stats ? `Casual: ${stats.casualUsers} · Inactive: ${stats.inactiveUsers}` : "",
      icon: TrendingUp,
      color: "text-green-400",
    },
    {
      title: "Churn risk",
      value: stats ? String(stats.churnRiskCount) : "—",
      detail: "Users flagged as churn risk",
      icon: AlertTriangle,
      color: "text-red-400",
    },
    {
      title: "Analytics records",
      value: String(analytics.length),
      detail: "Records loaded on this page",
      icon: Activity,
      color: "text-purple-400",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8 flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-4xl font-bold text-white mb-2">FIDARAR AI Admin</h1>
            <p className="text-slate-400">System overview and user analytics</p>
          </div>
          <Button onClick={handleExport} variant="outline" size="lg" className="text-white" disabled={dataLoading}>
            <Download className="mr-2 h-4 w-4" />
            Export report (JSON)
          </Button>
        </div>

        {dataLoading && (
          <div className="flex items-center gap-2 text-slate-300 mb-6">
            <Loader2 className="w-5 h-5 animate-spin" />
            Loading analytics...
          </div>
        )}
        {dataError && !dataLoading && (
          <Card className="bg-slate-800 border-amber-700 mb-6">
            <CardContent className="pt-6 text-amber-200">
              Analytics data could not be loaded. The database may not be configured yet, so the
              numbers below may be empty.
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title} className="bg-slate-800 border-slate-700">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-slate-200 text-sm font-medium">{card.title}</CardTitle>
                  <Icon className={`h-4 w-4 ${card.color}`} />
                </CardHeader>
                <CardContent>
                  <div className={`text-3xl font-bold ${card.color}`}>{card.value}</div>
                  {card.detail && <p className="text-slate-400 text-sm mt-2">{card.detail}</p>}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="bg-slate-800 border-slate-700">
            <TabsTrigger value="overview" className="text-slate-200">Overview</TabsTrigger>
            <TabsTrigger value="users" className="text-slate-200">Users</TabsTrigger>
            <TabsTrigger value="churn" className="text-slate-200">Churn risk</TabsTrigger>
            <TabsTrigger value="ai" className="text-slate-200">AI analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-slate-200">API usage</CardTitle>
                <CardDescription className="text-slate-400">
                  Real recorded API usage from the server.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AnalyticsCharts />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="users" className="space-y-6">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-slate-200">Most engaged users</CardTitle>
                <CardDescription className="text-slate-400">
                  Ranked by recorded engagement score.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {topUsers.length === 0 ? (
                  <p className="text-slate-400">No user analytics recorded yet.</p>
                ) : (
                  <div className="space-y-4">
                    {topUsers.map((record) => (
                      <div key={record.id} className="flex items-center justify-between p-3 border border-slate-700 rounded-lg">
                        <div>
                          <p className="font-medium text-slate-200">User #{record.userId}</p>
                          <p className="text-sm text-slate-400">
                            Sessions: {record.totalSessions} · Messages: {record.totalMessages}
                          </p>
                        </div>
                        <Badge variant={parseFloat(record.engagementScore || "0") > 70 ? "default" : "secondary"}>
                          {parseFloat(record.engagementScore || "0").toFixed(0)}% engagement
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="churn" className="space-y-6">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-slate-200">Churn risk users</CardTitle>
                <CardDescription className="text-slate-400">
                  Users the analytics service has flagged as churn risk.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {churnUsers.length === 0 ? (
                  <p className="text-slate-400">No users are currently flagged as churn risk.</p>
                ) : (
                  <div className="space-y-4">
                    {churnUsers.slice(0, 20).map((record) => (
                      <div key={record.id} className="flex items-center justify-between p-3 border border-red-700 rounded-lg bg-red-500/10">
                        <div>
                          <p className="font-medium text-slate-200">User #{record.userId}</p>
                          <p className="text-sm text-slate-400">
                            Last active:{" "}
                            {record.lastActivityAt
                              ? new Date(record.lastActivityAt).toLocaleDateString()
                              : "Unknown"}
                          </p>
                        </div>
                        <Badge variant="destructive">
                          {parseFloat(record.engagementScore || "0").toFixed(0)}% engagement
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="ai" className="space-y-6">
            <AIAnalyticsDashboard />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
