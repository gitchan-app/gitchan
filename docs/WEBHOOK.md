# Receive GitHub webhooks in GitChan

GitChan can refresh the signed-in account’s notifications after it receives a verified repository event. Open **Settings → GitHub webhooks** to set up one repository. Keep GitChan running to receive deliveries.

1. Enable the receiver and enter the repository as `owner/repository`. Set a shared secret with 16 to 512 characters and no whitespace. GitChan keeps it in the operating system’s secure storage.
2. Keep the default path `/webhooks/github` or enter your own, such as `/teams/design/github-events`. For GitHub delivery, enter the public HTTPS origin you control, such as `https://hooks.example.com`. Save to see the local forwarding address and the GitHub Payload URL.
3. Use a reverse proxy or tunnel with a trusted TLS certificate to forward requests on that public path to the exact **Local forwarding address** shown by GitChan. The receiver listens on `127.0.0.1:38147` on the computer running GitChan. Preserve the request path, verb, raw body, and GitHub headers. For local tests, use the local address directly.
4. In your GitHub repository’s **Settings → Webhooks**, add or edit a webhook. Paste the **GitHub Payload URL**, choose **application/json**, enter the same **Secret**, and select which events GitHub should send. Keep SSL verification enabled. [GitHub webhook setup](https://docs.github.com/en/webhooks/using-webhooks/creating-webhooks)
5. Check **Recent Deliveries** in GitHub or redeliver a test event. GitChan shows the time of the last verified delivery while the receiver is running. A valid ping returns HTTP 200. Other valid events return HTTP 202 and schedule a notification refresh.

After changing your origin or path in GitChan, update both the forwarding rule and GitHub’s **Payload URL**. The receiver accepts requests for the current saved path and repository, with a valid `X-Hub-Signature-256` signature and a body of up to 2 MiB. A web request only triggers a refresh. The signed-in account’s subscriptions and permissions still determine which notifications appear. [GitHub signature validation](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)
