import React from "react";

export default class CallErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[Coupfie] Call screen render failed", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="screen-page call-start call-start-redesign call-render-fallback" role="alert">
        <div className="call-start-orbit"><span>♡</span></div>
        <div className="eyebrow">CALL SCREEN ERROR</div>
        <h1>Let's get you connected.</h1>
        <p className="muted">The call screen hit an unexpected error instead of opening. Your account and messages are safe.</p>
        <pre>{this.state.error?.message || "Unknown rendering error"}</pre>
        <button className="btn btn-primary" type="button" onClick={() => window.location.assign("/call")}>Try again</button>
        <a href="/chat">Back to chat</a>
      </main>
    );
  }
}
