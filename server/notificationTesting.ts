/**
 * Notification Testing Service
 * Provides endpoints for testing notification delivery across all channels
 */

import { notifyOwner } from './_core/notification.js';
import { getEmailService } from './emailService.js';

interface TestNotificationRequest {
  channels: ('email' | 'push' | 'sms' | 'webhook')[];
  recipient: string;
  subject: string;
  message: string;
  metadata?: Record<string, any>;
}

interface TestResult {
  channel: string;
  status: 'success' | 'failed' | 'pending';
  message: string;
  timestamp: Date;
  deliveryId?: string;
}

/**
 * Test email notification delivery
 */
export async function testEmailNotification(
  recipient: string,
  subject: string,
  message: string
): Promise<TestResult> {
  try {
    const sent = await getEmailService().sendEmail({
      to: recipient,
      subject: `[TEST] ${subject}`,
      html: `<h2>Notification Test</h2><p>${message}</p>`,
    });
    if (!sent) {
      return { channel: 'email', status: 'failed', message: 'Email service is not configured or delivery failed', timestamp: new Date() };
    }
    return { channel: 'email', status: 'success', message: 'Test email sent', timestamp: new Date() };
  } catch (error) {
    return {
      channel: 'email',
      status: 'failed',
      message: 'Email delivery failed',
      timestamp: new Date(),
    };
  }
}

/**
 * Test push notification delivery
 */
export async function testPushNotification(
  userId: string,
  subject: string,
  message: string
): Promise<TestResult> {
  try {
    void userId; void subject; void message;
    // No push provider is configured; report honestly instead of fake success.
    return { channel: 'push', status: 'failed', message: 'Push notifications are not configured', timestamp: new Date() };
  } catch (error) {
    return {
      channel: 'push',
      status: 'failed',
      message: 'Push notification failed',
      timestamp: new Date(),
    };
  }
}

/**
 * Test SMS notification delivery
 */
export async function testSMSNotification(
  phoneNumber: string,
  message: string
): Promise<TestResult> {
  try {
    void phoneNumber; void message;
    // No SMS provider is configured; report honestly instead of fake success.
    return { channel: 'sms', status: 'failed', message: 'SMS notifications are not configured', timestamp: new Date() };
  } catch (error) {
    return {
      channel: 'sms',
      status: 'failed',
      message: 'SMS delivery failed',
      timestamp: new Date(),
    };
  }
}

/**
 * Test webhook notification delivery
 */
export async function testWebhookNotification(
  webhookUrl: string,
  payload: Record<string, any>
): Promise<TestResult> {
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Test-Notification': 'true',
        'X-Timestamp': new Date().toISOString(),
      },
      body: JSON.stringify({
        type: 'test',
        ...payload,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return {
      channel: 'webhook',
      status: 'success',
      message: 'Webhook delivered',
      timestamp: new Date(),
      deliveryId: response.headers.get('x-delivery-id') || undefined,
    };
  } catch (error) {
    return {
      channel: 'webhook',
      status: 'failed',
      message: 'Webhook delivery failed',
      timestamp: new Date(),
    };
  }
}

/**
 * Test owner notification
 */
export async function testOwnerNotification(
  title: string,
  content: string
): Promise<TestResult> {
  try {
    const result = await notifyOwner({
      title: `[TEST] ${title}`,
      content,
    });

    return {
      channel: 'owner-notification',
      status: result ? 'success' : 'failed',
      message: result ? 'Owner notification sent' : 'Owner notification was not accepted',
      timestamp: new Date(),
    };
  } catch (error) {
    return {
      channel: 'owner-notification',
      status: 'failed',
      message: 'Owner notification failed',
      timestamp: new Date(),
    };
  }
}

/**
 * Run comprehensive notification tests
 */
export async function runComprehensiveNotificationTest(
  request: TestNotificationRequest
): Promise<TestResult[]> {
  const results: TestResult[] = [];

  // Test each requested channel
  for (const channel of request.channels) {
    switch (channel) {
      case 'email':
        results.push(
          await testEmailNotification(
            request.recipient,
            request.subject,
            request.message
          )
        );
        break;

      case 'push':
        results.push(
          await testPushNotification(
            request.recipient,
            request.subject,
            request.message
          )
        );
        break;

      case 'sms':
        results.push(
          await testSMSNotification(request.recipient, request.message)
        );
        break;

      case 'webhook':
        if (request.metadata?.webhookUrl) {
          results.push(
            await testWebhookNotification(
              request.metadata.webhookUrl,
              {
                subject: request.subject,
                message: request.message,
                ...request.metadata,
              }
            )
          );
        }
        break;
    }
  }

  return results;
}

/**
 * Generate notification test report
 */
export function generateTestReport(results: TestResult[]): {
  summary: {
    total: number;
    successful: number;
    failed: number;
    pending: number;
  };
  details: TestResult[];
  timestamp: Date;
} {
  const summary = {
    total: results.length,
    successful: results.filter((r) => r.status === 'success').length,
    failed: results.filter((r) => r.status === 'failed').length,
    pending: results.filter((r) => r.status === 'pending').length,
  };

  return {
    summary,
    details: results,
    timestamp: new Date(),
  };
}
