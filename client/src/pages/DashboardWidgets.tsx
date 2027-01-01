import { useState } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MessageSquare, User, CreditCard, Loader2, X } from "lucide-react";
import { trpc } from "@/lib/trpc";

/**
 * Dashboard widgets backed by the signed-in user's real data:
 * account (auth.me), conversations (chat.listConversations) and
 * subscription (sslcommerzPayment.getSubscription).
 * No sample revenue/activity numbers.
 */
export default function DashboardWidgets() {
  const [hidden, setHidden] = useState<string[]>([]);
  const meQuery = trpc.auth.me.useQuery(undefined, { retry: false });
  const conversationsQuery = trpc.chat.listConversations.useQuery(undefined, {
    retry: false,
    enabled: !!meQuery.data,
  });
  const subscriptionQuery = trpc.sslcommerzPayment.getSubscription.useQuery(undefined, {
    retry: false,
    enabled: !!meQuery.data,
  });

  const toggle = (id: string) =>
    setHidden((prev) => (prev.includes(id) ? prev.filter((h) => h !== id) : [...prev, id]));

  if (meQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-16 gap-2 text-gray-500">
        <Loader2 className="w-6 h-6 animate-spin" /> Loading...
      </div>
    );
  }

  if (!meQuery.data) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold">Dashboard widgets</h1>
        <p className="text-gray-600">Sign in to see widgets with your own FIDARAR AI data.</p>
        <Button asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  const conversations = [...(conversationsQuery.data ?? [])].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  const subscription = subscriptionQuery.data?.subscription;
  const subscriptionPlan =
    subscription && "plan" in subscription ? String(subscription.plan) : null;

  const widgets = [
    {
      id: "conversations",
      title: "Your conversations",
      icon: MessageSquare,
      body: conversationsQuery.isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : conversationsQuery.isError ? (
        <p className="text-sm text-gray-500">Conversations could not be loaded right now.</p>
      ) : (
        <>
          <p className="text-3xl font-bold">{conversations.length}</p>
          <p className="text-sm text-gray-500">
            {conversations.length === 0
              ? "No conversations yet — start your first chat."
              : `Latest: ${conversations[0].title}`}
          </p>
          <Button asChild size="sm" variant="outline" className="mt-2">
            <Link href="/chat">New chat</Link>
          </Button>
        </>
      ),
    },
    {
      id: "account",
      title: "Your account",
      icon: User,
      body: (
        <>
          <p className="font-semibold">{meQuery.data.name || "No name set"}</p>
          <p className="text-sm text-gray-500 break-all">{meQuery.data.email}</p>
          <Button asChild size="sm" variant="outline" className="mt-2">
            <Link href="/profile-settings">Account settings</Link>
          </Button>
        </>
      ),
    },
    {
      id: "subscription",
      title: "Subscription",
      icon: CreditCard,
      body: subscriptionQuery.isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : subscriptionQuery.isError ? (
        <p className="text-sm text-gray-500">
          Billing information is not available right now. Payments may not be enabled yet.
        </p>
      ) : (
        <>
          <p className="text-3xl font-bold capitalize">{subscriptionPlan ?? "Free"}</p>
          <p className="text-sm text-gray-500">Status: {subscription?.status ?? "—"}</p>
          <Button asChild size="sm" variant="outline" className="mt-2">
            <Link href="/payment">View plans</Link>
          </Button>
        </>
      ),
    },
  ];

  return (
    <div className="space-y-6 p-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold">Dashboard widgets</h1>
        <p className="text-gray-600">Your FIDARAR AI data at a glance. Hide a widget with its × button.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {widgets
          .filter((widget) => !hidden.includes(widget.id))
          .map((widget) => {
            const Icon = widget.icon;
            return (
              <Card key={widget.id}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Icon className="w-4 h-4" />
                    {widget.title}
                  </CardTitle>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toggle(widget.id)}
                    aria-label={`Hide ${widget.title} widget`}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </CardHeader>
                <CardContent className="space-y-1">{widget.body}</CardContent>
              </Card>
            );
          })}
      </div>
      {hidden.length > 0 && (
        <Button variant="outline" onClick={() => setHidden([])}>
          Show hidden widgets ({hidden.length})
        </Button>
      )}
      {conversations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent conversations</CardTitle>
            <CardDescription>Your most recently updated chats.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {conversations.slice(0, 5).map((conversation) => (
              <Link
                key={conversation.id}
                href={`/chat/${conversation.id}`}
                className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50"
              >
                <span className="font-medium truncate">{conversation.title}</span>
                <span className="text-sm text-gray-500 shrink-0 ml-3">
                  {new Date(conversation.updatedAt).toLocaleDateString()}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
