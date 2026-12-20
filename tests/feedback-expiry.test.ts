import { afterEach, describe, expect, it, vi } from "vitest";
import { feedbackExpiry } from "@/components/cockpit/feedback-expiry";

class TestNode {
  contains(value: unknown) { return value === this; }
}
class TestElement extends TestNode {
  closest() { return this; }
  matches() { return false; }
}
class TestDocument extends EventTarget {
  hidden = false;
  activeElement = null;
  querySelector() { return null; }
  send(type: string, target: TestElement) {
    const event = new Event(type);
    Object.defineProperty(event, "target", { value: target });
    this.dispatchEvent(event);
  }
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("durée des messages d’actualisation", () => {
  it("suspend le délai au focus, au survol et en arrière-plan, puis reprend le temps restant", () => {
    vi.useFakeTimers();
    const doc = new TestDocument();
    vi.stubGlobal("document", doc); vi.stubGlobal("Element", TestElement); vi.stubGlobal("Node", TestNode);
    const target = new TestElement();
    const dismiss = vi.fn();
    const stop = feedbackExpiry(3500, dismiss);
    vi.advanceTimersByTime(1000);
    doc.send("focusin", target);
    vi.advanceTimersByTime(6000);
    expect(dismiss).not.toHaveBeenCalled();
    doc.send("pointerover", target);
    doc.send("focusout", target);
    vi.advanceTimersByTime(6000);
    expect(dismiss).not.toHaveBeenCalled();
    doc.send("pointerout", target);
    doc.hidden = true; doc.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(6000);
    expect(dismiss).not.toHaveBeenCalled();
    doc.hidden = false; doc.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(2499);
    expect(dismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dismiss).toHaveBeenCalledTimes(1);
    stop();
  });

  it("annule les délais et les écouteurs lors du remplacement ou démontage", () => {
    vi.useFakeTimers();
    const doc = new TestDocument();
    vi.stubGlobal("document", doc); vi.stubGlobal("Element", TestElement); vi.stubGlobal("Node", TestNode);
    const dismiss = vi.fn();
    const stop = feedbackExpiry(7000, dismiss);
    stop();
    doc.send("focusin", new TestElement());
    vi.advanceTimersByTime(10000);
    expect(dismiss).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
