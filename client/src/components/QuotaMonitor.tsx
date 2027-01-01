import { AlertCircle, CheckCircle, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/contexts/LanguageContext";

export interface QuotaMetric {
  name: string;
  used: number;
  limit: number;
  unit: string;
  resetDate?: Date;
}

interface QuotaMonitorProps {
  tier?: "free" | "pro" | "enterprise";
  metrics?: QuotaMetric[];
  onUpgrade?: () => void;
}

/**
 * Shows quota usage only when real metrics are passed in.
 * With no real data it renders nothing instead of invented numbers.
 */
export function QuotaMonitor({ metrics = [], onUpgrade }: QuotaMonitorProps) {
  const { t } = useLanguage();

  if (metrics.length === 0) return null;

  const warningThreshold = 0.8;
  const percentageOf = (metric: QuotaMetric) =>
    metric.limit > 0 ? (metric.used / metric.limit) * 100 : 0;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">{t("Usage and quota", "ব্যবহার ও কোটা")}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {metrics.map((metric) => {
          const percentage = percentageOf(metric);
          const isWarning = percentage >= warningThreshold * 100 && percentage < 100;
          const isExceeded = percentage >= 100;
          return (
            <Card key={metric.name}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium">{metric.name}</CardTitle>
                  {isExceeded || isWarning ? (
                    <AlertCircle className={`h-4 w-4 ${isExceeded ? "text-red-600" : "text-yellow-600"}`} />
                  ) : (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {metric.used.toLocaleString()} / {metric.limit.toLocaleString()} {metric.unit}
                  </span>
                  <span className="font-semibold">{Math.round(percentage)}%</span>
                </div>
                <Progress value={Math.min(percentage, 100)} className="h-2" />
                {metric.resetDate && (
                  <p className="text-xs text-muted-foreground">
                    {t("Resets on", "আবার শুরু হবে")} {metric.resetDate.toLocaleDateString()}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {onUpgrade && (
        <button
          onClick={onUpgrade}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium inline-flex items-center gap-2"
        >
          <TrendingUp className="h-4 w-4" />
          {t("View plans", "প্ল্যান দেখুন")}
        </button>
      )}
    </div>
  );
}

export default QuotaMonitor;
