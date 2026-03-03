# Why our WebRTC logger broke Google Meet (and how ir-webrtc-monitoring-poc doesn’t)

## Summary

**Our extension** replaced `pc.setLocalDescription`, `pc.setRemoteDescription`, and `pc.addIceCandidate` with wrappers that logged and then called the originals. That **changes the behavior** of the connection object (different function references, promise chains) and can break apps like Google Meet.

**ir-webrtc-monitoring-poc** never overrides any methods on the connection. It only **adds** event listeners and a `getStats()` interval. The `RTCPeerConnection` instance returned to the page is the **unmodified native object**. So the app behaves exactly as without the extension.

## Differences

| Aspect | Our version (broken) | ir-webrtc-monitoring-poc (working) |
|--------|----------------------|-------------------------------------|
| **Constructor** | `new OriginalPC()` then **replace** `pc.setLocalDescription`, `pc.setRemoteDescription`, `pc.addIceCandidate` with wrappers | `new OriginalPC()` then **only** `trackConnection(pc)` (listeners + getStats). **Return same pc, no method overrides** |
| **Returned object** | Same `pc` but with **three methods replaced** | Same **native** `pc`, no methods changed |
| **Static API** | Copy `OriginalPC` properties onto our constructor | `Object.setPrototypeOf(Wrapper, OriginalPC)` so wrapper inherits `generateCertificate` etc. |
| **Promise chain** | We do `return originalSetLocalDescription(...).then(...)`. We return a **new** promise; microtask order and identity change. | No wrapper: page gets the **original** promise from the browser. |
| **Observation** | We log by **intercepting** method calls (and events) | They observe only via **events** and **getStats()** (no interception of API calls) |

## Why replacing methods breaks Meet

1. **Promise identity / chaining**  
   The page may rely on the exact promise returned by `setLocalDescription()` / `setRemoteDescription()` / `addIceCandidate()` (e.g. same object, specific then/catch order). Our wrapper returns a *new* promise that chains from the original. That can change timing and error handling and break assumptions in Meet’s flow.

2. **Function identity**  
   Code that checks or stores references to the native methods (e.g. for debugging or feature detection) can see our wrapper instead and behave differently.

3. **Arguments / overloads**  
   We only forwarded the first argument in some places. If the page ever passed extra arguments or used a different overload, we could have broken that path.

So the safe approach is: **do not replace any methods on the connection**. Only add listeners and call `getStats()` periodically, like the working plugin.

## What we keep vs give up

- **Keep:** Connection lifecycle, ICE candidate (local) and errors, all state changes, tracks, errors, and **stats** (from our existing `getStats()` interval).  
- **Give up (unless we add non-breaking logging):** Logging inside `setLocalDescription` / `setRemoteDescription` / `addIceCandidate` (SDP and remote candidates). We could add **prototype-level** logging that calls the original and then logs (without wrapping the return value), so we still don’t change behavior.

## Injection timing

- **ir-webrtc-monitoring-poc** injects when `document.head || document.documentElement` exists, else on `DOMContentLoaded`. So injection can be slightly later than `document_start`.  
- We inject at `document_start` (or after an async storage check).  
The main fix is **not** injection timing but **not overriding methods**.
