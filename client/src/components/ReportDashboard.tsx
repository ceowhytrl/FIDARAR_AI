import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileText, Plus, Trash2, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

type ReportType = "activity" | "revenue" | "performance" | "team" | "custom";
type Frequency = "once" | "daily" | "weekly" | "monthly" | "quarterly";

/**
 * Scheduled reports using the real server shape:
 * report = { id, name, type, frequency, status, recipients, nextScheduledAt, ... }
 * stats = { totalScheduled, activeSchedules, pausedSchedules, totalGenerated,
 *           successfulDeliveries, failedDeliveries }
 */
export function ReportDashboard() {
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<ReportType>("activity");
  const [newFrequency, setNewFrequency] = useState<Frequency>("weekly");
  const [newRecipients, setNewRecipients] = useState("");

  const reportsQuery = trpc.reportScheduling.getScheduledReports.useQuery(undefined, { retry: false });
  const statsQuery = trpc.reportScheduling.getReportStats.useQuery(undefined, { retry: false });
  const refetchAll = () => {
    reportsQuery.refetch();
    statsQuery.refetch();
  };

  const createMutation = trpc.reportScheduling.createScheduledReport.useMutation({
    onSuccess: () => {
      refetchAll();
      setIsCreating(false);
      setNewName("");
      setNewRecipients("");
      toast.success("রিপোর্ট তৈরি করা হয়েছে");
    },
    onError: () => toast.error("রিপোর্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।"),
  });
  const deleteMutation = trpc.reportScheduling.deleteScheduledReport.useMutation({
    onSuccess: () => {
      refetchAll();
      toast.success("রিপোর্ট মুছে ফেলা হয়েছে");
    },
    onError: () => toast.error("রিপোর্ট মোছা যায়নি।"),
  });
  const generateMutation = trpc.reportScheduling.generateReportManually.useMutation({
    onSuccess: () => {
      refetchAll();
      toast.success("রিপোর্ট তৈরি করা হয়েছে");
    },
    onError: () => toast.error("রিপোর্ট তৈরি করা যায়নি।"),
  });

  const handleCreate = () => {
    if (!newName.trim()) {
      toast.error("রিপোর্টের নাম দিন");
      return;
    }
    createMutation.mutate({
      name: newName.trim(),
      reportType: newType,
      frequency: newFrequency,
      recipients: newRecipients.split(",").map((r) => r.trim()).filter(Boolean),
    });
  };

  const typeLabel = (type: string) =>
    ({ activity: "কার্যকলাপ", revenue: "রাজস্ব", performance: "পারফরম্যান্স", team: "টিম", custom: "কাস্টম" })[type] ?? type;
  const frequencyLabel = (freq: string) =>
    ({ once: "একবার", daily: "দৈনিক", weekly: "সাপ্তাহিক", monthly: "মাসিক", quarterly: "ত্রৈমাসিক" })[freq] ?? freq;

  const stats = statsQuery.data;
  const reports = reportsQuery.data ?? [];

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5" />
          <h2 className="text-2xl font-bold">রিপোর্ট ড্যাশবোর্ড</h2>
        </div>
        <Button onClick={() => setIsCreating(true)}>
          <Plus className="w-4 h-4 mr-2" />
          নতুন রিপোর্ট
        </Button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">মোট নির্ধারিত রিপোর্ট</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-bold">{stats.totalScheduled}</div></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">সক্রিয়</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-bold text-green-600">{stats.activeSchedules}</div></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">মোট তৈরি</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-bold">{stats.totalGenerated}</div></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">সফল পাঠানো</CardTitle></CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.successfulDeliveries}</div>
              <p className="text-xs text-gray-500">ব্যর্থ: {stats.failedDeliveries} · থামানো: {stats.pausedSchedules}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="space-y-4">
        {reportsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin" /> লোড হচ্ছে...
          </div>
        ) : reportsQuery.isError ? (
          <Card><CardContent className="pt-6 text-center text-gray-500">রিপোর্ট লোড করা যায়নি। সাইন ইন করা আছে কি না দেখুন।</CardContent></Card>
        ) : reports.length === 0 ? (
          <Card><CardContent className="pt-6 text-center text-gray-500">কোনো রিপোর্ট নেই। নতুন রিপোর্ট তৈরি করুন।</CardContent></Card>
        ) : (
          reports.map((report) => (
            <Card key={report.id} className="hover:bg-gray-50">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-lg">{report.name}</CardTitle>
                    <CardDescription>
                      {typeLabel(report.type)} • {frequencyLabel(report.frequency)}
                    </CardDescription>
                  </div>
                  <Badge variant={report.status === "active" ? "default" : "secondary"}>
                    {report.status === "active" ? "সক্রিয়" : "থামানো"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">প্রাপক</p>
                      <p className="font-medium">{report.recipients.length} জন</p>
                    </div>
                    <div>
                      <p className="text-gray-500">পরবর্তী নির্ধারিত</p>
                      <p className="font-medium">
                        {report.nextScheduledAt
                          ? new Date(report.nextScheduledAt).toLocaleDateString("bn-BD")
                          : "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={generateMutation.isPending}
                      onClick={() => generateMutation.mutate({ reportId: report.id })}
                    >
                      <Download className="w-4 h-4 mr-2" />
                      এখনই তৈরি করুন
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate({ reportId: report.id })}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      মুছুন
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {isCreating && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader><CardTitle>নতুন রিপোর্ট তৈরি করুন</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">রিপোর্টের নাম</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 border rounded-md"
                  placeholder="রিপোর্টের নাম"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">রিপোর্টের ধরন</label>
                <select className="w-full px-3 py-2 border rounded-md" value={newType} onChange={(e) => setNewType(e.target.value as ReportType)}>
                  <option value="activity">কার্যকলাপ</option>
                  <option value="revenue">রাজস্ব</option>
                  <option value="performance">পারফরম্যান্স</option>
                  <option value="team">টিম</option>
                  <option value="custom">কাস্টম</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">ফ্রিকোয়েন্সি</label>
                <select className="w-full px-3 py-2 border rounded-md" value={newFrequency} onChange={(e) => setNewFrequency(e.target.value as Frequency)}>
                  <option value="once">একবার</option>
                  <option value="daily">দৈনিক</option>
                  <option value="weekly">সাপ্তাহিক</option>
                  <option value="monthly">মাসিক</option>
                  <option value="quarterly">ত্রৈমাসিক</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">প্রাপক (কমা দিয়ে আলাদা করুন)</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 border rounded-md"
                  placeholder="name@example.com"
                  value={newRecipients}
                  onChange={(e) => setNewRecipients(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={() => setIsCreating(false)} variant="outline">বাতিল</Button>
                <Button onClick={handleCreate} disabled={createMutation.isPending}>
                  {createMutation.isPending ? "তৈরি হচ্ছে..." : "তৈরি করুন"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default ReportDashboard;
