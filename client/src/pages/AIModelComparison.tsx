import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

type AIModel = "chatgpt" | "gemini" | "claude" | "perplexity" | "grok";
const MODEL_IDS: AIModel[] = ["chatgpt", "gemini", "claude", "perplexity", "grok"];

/**
 * Compare real model responses. The model list comes from the server
 * (aiModels.getAvailableModels) and results from aiModels.compareModels.
 * No invented accuracy, cost or response-time figures are shown —
 * only what the server actually returned for this prompt.
 */
export function AIModelComparison() {
  const [selectedModels, setSelectedModels] = useState<AIModel[]>(["chatgpt", "gemini", "claude"]);
  const [prompt, setPrompt] = useState("");
  const [results, setResults] = useState<
    { model: string; modelName: string; content: string; tokens: number; responseTime: number; error?: string }[]
  >([]);

  const availableModelsQuery = trpc.aiModels.getAvailableModels.useQuery(undefined, { retry: false });
  const compareModels = trpc.aiModels.compareModels.useMutation();
  const availableModels = availableModelsQuery.data ?? [];

  const toggleModel = (model: AIModel) =>
    setSelectedModels((prev) =>
      prev.includes(model) ? prev.filter((m) => m !== model) : [...prev, model]
    );

  const handleCompare = async () => {
    if (!prompt.trim() || selectedModels.length === 0) return;
    try {
      const response = await compareModels.mutateAsync({
        messages: [{ role: "user", content: prompt.trim() }],
        models: selectedModels,
      });
      setResults(response);
    } catch {
      toast.error("Comparison failed. The selected models may not be configured yet.");
    }
  };

  return (
    <div className="space-y-6 p-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold">AI Model Comparison</h1>
        <p className="text-gray-600">Send one prompt to several models and compare their actual replies.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Select models</CardTitle>
          <CardDescription>
            {availableModelsQuery.isLoading
              ? "Loading models from the server..."
              : availableModels.length > 0
                ? "Models reported by the server."
                : "No models are configured on the server yet."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {MODEL_IDS.map((modelId) => {
              const serverModel = availableModels.find((m) => m.id === modelId);
              const isAvailable = !!serverModel;
              return (
                <button
                  key={modelId}
                  onClick={() => isAvailable && toggleModel(modelId)}
                  disabled={!isAvailable}
                  className={`p-4 rounded-lg border-2 transition text-left ${
                    selectedModels.includes(modelId) && isAvailable
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200"
                  } ${isAvailable ? "hover:border-gray-300" : "opacity-50 cursor-not-allowed"}`}
                >
                  <div className="text-3xl mb-2">{serverModel?.icon ?? "🤖"}</div>
                  <div className="font-semibold text-sm">{serverModel?.name ?? modelId}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    {isAvailable ? serverModel.description : "Not configured"}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Test prompt</CardTitle>
          <CardDescription>Enter a prompt to compare model responses</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter your prompt here..."
            className="w-full h-32 p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Button
            onClick={handleCompare}
            disabled={compareModels.isPending || !prompt.trim() || selectedModels.length === 0}
            className="w-full"
          >
            {compareModels.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Comparing...
              </>
            ) : (
              "Compare models"
            )}
          </Button>
        </CardContent>
      </Card>

      {results.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">Results</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {results.map((result) => (
              <Card key={result.model}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>{result.modelName}</CardTitle>
                    <Badge variant="outline">{result.responseTime}ms</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {result.error ? (
                    <div className="text-red-500 text-sm">
                      This model could not answer. It may not be configured yet.
                    </div>
                  ) : (
                    <>
                      <div className="bg-gray-50 p-4 rounded-lg max-h-64 overflow-y-auto">
                        <p className="text-sm text-gray-700 whitespace-pre-wrap">{result.content}</p>
                      </div>
                      <p className="text-sm text-gray-600">
                        Tokens reported by the server:{" "}
                        <span className="font-semibold text-gray-900">{result.tokens}</span>
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default AIModelComparison;
