import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Search, ChevronLeft, ChevronRight, CheckCircle, XCircle, Clock, Loader2, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Payment history from the real server record:
 * trpc.sslcommerzPayment.getTransactionHistory
 * No mock transactions; empty and not-configured states are shown honestly.
 */
export default function PaymentHistory() {
  const { t, lang } = useLanguage();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const historyQuery = trpc.sslcommerzPayment.getTransactionHistory.useQuery(undefined, {
    retry: false,
  });
  const transactions = useMemo(
    () =>
      [...(historyQuery.data?.transactions ?? [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [historyQuery.data]
  );

  const filtered = transactions.filter((txn) => {
    if (statusFilter !== "all" && txn.status !== statusFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return txn.transactionId.toLowerCase().includes(q) || txn.plan.toLowerCase().includes(q);
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage));
  const page = Math.min(currentPage, totalPages);
  const paginated = filtered.slice((page - 1) * itemsPerPage, page * itemsPerPage);

  const statusLabel = (status: string) => {
    switch (status) {
      case "completed":
        return t("Completed", "সম্পন্ন");
      case "pending":
        return t("Pending", "অপেক্ষমাণ");
      case "failed":
        return t("Failed", "ব্যর্থ");
      case "cancelled":
        return t("Cancelled", "বাতিল");
      default:
        return status;
    }
  };

  const statusIcon = (status: string) => {
    if (status === "completed") return <CheckCircle className="w-5 h-5 text-green-600" />;
    if (status === "pending") return <Clock className="w-5 h-5 text-yellow-600" />;
    return <XCircle className="w-5 h-5 text-red-600" />;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t("Payment history", "পেমেন্টের ইতিহাস")}</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            {t("Your FIDARAR AI payment records", "আপনার FIDARAR AI পেমেন্টের রেকর্ড")}
          </p>
        </div>

        {historyQuery.isLoading ? (
          <Card>
            <CardContent className="py-12 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin" />
              {t("Loading payment history...", "পেমেন্টের ইতিহাস লোড হচ্ছে...")}
            </CardContent>
          </Card>
        ) : historyQuery.isError ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <CreditCard className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-slate-700 dark:text-slate-200 font-medium">
                {historyQuery.error.data?.code === "UNAUTHORIZED"
                  ? t("Please sign in to see your payment history.", "পেমেন্টের ইতিহাস দেখতে সাইন ইন করুন।")
                  : t("Payment history is not available right now.", "পেমেন্টের ইতিহাস এখন পাওয়া যাচ্ছে না।")}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {historyQuery.error.data?.code === "UNAUTHORIZED"
                  ? t("Your records are only shown to your own account.", "আপনার রেকর্ড শুধু আপনার নিজের অ্যাকাউন্টেই দেখানো হয়।")
                  : t(
                      "Payments may not be enabled yet, or the payment service is not configured.",
                      "পেমেন্ট এখনো চালু নাও হতে পারে, অথবা পেমেন্ট সেবা এখনো সেটআপ করা হয়নি।"
                    )}
              </p>
              {historyQuery.error.data?.code === "UNAUTHORIZED" && (
                <Button asChild>
                  <Link href="/login">{t("Sign in", "সাইন ইন")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ) : transactions.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <CreditCard className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-slate-700 dark:text-slate-200 font-medium">
                {t("No payments yet", "এখনো কোনো পেমেন্ট নেই")}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t(
                  "When you make a payment, it will appear here.",
                  "পেমেন্ট করলে তা এখানে দেখা যাবে।"
                )}
              </p>
              <Button asChild variant="outline">
                <Link href="/payment">{t("View plans", "প্ল্যান দেখুন")}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
                <Input
                  placeholder={t("Search by transaction ID or plan", "লেনদেনের আইডি বা প্ল্যান দিয়ে খুঁজুন")}
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="pl-10"
                />
              </div>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="sm:w-48">
                  <SelectValue placeholder={t("All statuses", "সব অবস্থা")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("All statuses", "সব অবস্থা")}</SelectItem>
                  <SelectItem value="completed">{t("Completed", "সম্পন্ন")}</SelectItem>
                  <SelectItem value="pending">{t("Pending", "অপেক্ষমাণ")}</SelectItem>
                  <SelectItem value="failed">{t("Failed", "ব্যর্থ")}</SelectItem>
                  <SelectItem value="cancelled">{t("Cancelled", "বাতিল")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>{t("Transactions", "লেনদেন")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {paginated.length === 0 ? (
                  <p className="text-center text-slate-500 py-8">
                    {t("No transactions match your search.", "আপনার খোঁজের সঙ্গে মিলে এমন লেনদেন নেই।")}
                  </p>
                ) : (
                  paginated.map((txn) => (
                    <div key={txn.id} className="flex items-center justify-between gap-4 p-4 border rounded-lg dark:border-slate-700">
                      <div className="flex items-center gap-3 min-w-0">
                        {statusIcon(txn.status)}
                        <div className="min-w-0">
                          <p className="font-semibold capitalize text-slate-900 dark:text-white">
                            {txn.plan} {t("plan", "প্ল্যান")}
                          </p>
                          <p className="text-sm text-slate-500 dark:text-slate-400 truncate">
                            {txn.transactionId} ·{" "}
                            {new Date(txn.createdAt).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-US")}
                            {txn.paymentMethod ? ` · ${txn.paymentMethod}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {txn.currency} {txn.amount}
                        </p>
                        <Badge variant={txn.status === "completed" ? "default" : "secondary"}>
                          {statusLabel(txn.status)}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setCurrentPage(page - 1)}>
                  <ChevronLeft className="w-4 h-4" />
                  {t("Previous", "আগের")}
                </Button>
                <span className="text-sm text-slate-500">
                  {t(`Page ${page} of ${totalPages}`, `পৃষ্ঠা ${page} / ${totalPages}`)}
                </span>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setCurrentPage(page + 1)}>
                  {t("Next", "পরের")}
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
