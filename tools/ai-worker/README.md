# AI box worker

Runs TwoGether's bedtime stories and naughty-mode cards on your own model. It only makes outgoing calls: it asks Convex
for a job, runs the prompt on the local model and posts the reply. No open port, no tunnel. While the box is off, jobs wait.

Node, one file, no dependencies.

## Once, on your computer

    openssl rand -hex 32                              # make a secret
    npx convex env set AI_WORKER_SECRET <that value>  # add --prod for production

## On the box

Copy this folder over, then:

    cp .env.example .env    # fill in all four values
    chmod 600 .env
    docker compose up -d --build

Without Docker (Node 22 or newer): `node worker.mjs`, under systemd or similar so it restarts.

For Ollama on the host outside compose, it has to listen beyond its own loopback for the container to reach it
(`OLLAMA_HOST=0.0.0.0`, then keep port 11434 off the internet), or run the worker without Docker.

## Is it connected?

- `docker compose logs -f ai-worker` shows `polling …` then `connected`, and a line per job ending `saved`.
- In the app, Settings › **AI box** says *Online* (it checks in at least every 2 minutes).
- `Convex said 401` means the two secrets differ. `Convex said 404` usually means `CONVEX_SITE_URL` is the
  `.convex.cloud` address, or this branch isn't deployed.

While the model server isn't answering (`GET /models`), the worker claims nothing, so jobs wait and the app shows the box as offline.

A job that ends `rejected` had a reply that failed the server's checks. It is retried, three attempts in all.
The logs never contain prompts or replies.
