import { StreamingChat } from "@/components/StreamingChat";

/**
 * Homepage / guest chat. Streaming replies; live when an AI key is
 * configured on the server, otherwise clearly labelled demo mode.
 */
export function DemoChat() {
  return <StreamingChat variant="card" />;
}
