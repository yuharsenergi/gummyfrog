# PUML Studio

**PUML Studio** is a 100% offline, browser-based PlantUML diagram generator built with pure TypeScript and React. It is designed for local staging and air-gapped intranet teams that need fast architecture diagramming without relying on a Java PlantUML server, external CDN, or internet connection at runtime.

---

## Features

- **Pure TypeScript PlantUML Engine** — Sequence, Activity/Flowchart, Class, ER, Component, Use Case, State, and MindMap diagrams parsed and rendered locally as SVG
- **Collapsible Collections Sidebar** — Organize diagrams into collapsible groups, search/filter, drag-and-drop between collections, and export/import collections as JSON
- **Automatic Session Restore** — Saves collections, open files, unsaved edits, active diagram, layout mode, and preferences in browser storage (`localStorage`) with one-click **Restore**
- **Theme & Editor Customization** — Top-right **Settings** panel featuring Dark/Light modes, 6 UI theme presets (`Obsidian Ink`, `Midnight Code`, `Forest Night`, `Crisp Paper`, `Warm Linen`, `Cloud Mist`), 7 accent colors, font size & line height sliders, diagram render themes, word wrap, line numbers, preview grid, and tab size
- **Granular Browser Cache Controls** — Choose between **Clear Saved Tabs** (resets workspace tabs and backup while keeping theme preferences) and **Reset All** (clears all cached data and preferences back to factory defaults)
- **Local Directory Support** — Load and save `.puml` files directly from and to your local disk (with browser download fallbacks)
- **Standalone Export** — Export diagrams as crisp **SVG** or high-DPI **PNG** (1x / 2x / 3x, optional transparent background)
- **Offline Bundled Fonts & Rocky Linux 9.2 Container** — `Plus Jakarta Sans` and `JetBrains Mono` are bundled inside `dist/` and served via a hardened non-root Nginx image

---

## Docker Deployment (Rocky Linux 9.2)

The included `Dockerfile` uses a two-stage **Rocky Linux 9.2** (`rockylinux:9.2`) build:

1. **Builder stage**: Enables Node.js 20 LTS and compiles the static React + Vite bundle into `/app/dist`.
2. **Runtime stage**: Installs Nginx, copies the compiled static bundle, and serves it on port **`8080`** as the non-root `nginx` user with gzip compression, SPA fallback, security headers, and a `/healthz` endpoint.

### Prerequisites

- Docker Engine **24+** (or Podman with Docker compatibility)
- Docker Compose **v2+** (`docker compose`)
- Internet access **only on the build machine** (the resulting runtime container runs completely offline)

---

### Option 1: Deploy with Docker Compose (Recommended)

1. Clone or copy this repository to your server or build machine.
2. Build and start the container in the background:

```bash
docker compose up -d --build
```

3. Verify the container is running and healthy:

```bash
docker compose ps
curl -fsS http://localhost:8080/healthz
```

Expected output:

```text
ok
```

4. Open **http://localhost:8080** (or `http://<server-ip>:8080`) in your browser.

#### Use a Custom Host Port

Override the host port with `PUML_PORT` (defaults to `8080`):

```bash
PUML_PORT=3080 docker compose up -d
```

---

### Option 2: Build and Run with Plain Docker CLI

```bash
# Build the Rocky Linux 9.2 image
docker build -t puml-studio:rocky9.2 .

# Run the container
docker run -d \
  --name puml-studio \
  --restart unless-stopped \
  -p 8080:8080 \
  --read-only \
  --tmpfs /tmp \
  --security-opt no-new-privileges:true \
  puml-studio:rocky9.2
```

---

### Air-Gapped / Offline Staging Deployment

To deploy onto an isolated staging server with **no internet access**:

**1. On a machine with internet access:**

```bash
# Build the image
docker compose build

# Save the image to a portable archive
docker save -o puml-studio-rocky9.2.tar puml-studio:rocky9.2
```

**2. Transfer these two files to the offline staging host** (via `scp`, USB, or internal artifact storage):

- `puml-studio-rocky9.2.tar`
- `docker-compose.yml`

**3. On the offline staging server:**

```bash
# Load the Docker image
docker load -i puml-studio-rocky9.2.tar

# Start without attempting to rebuild or pull
docker compose up -d --no-build

# Verify health
curl -fsS http://localhost:8080/healthz
```

---

### Rocky Linux Host Firewall (firewalld)

If remote machines on the local staging network need to access port `8080`:

```bash
sudo firewall-cmd --permanent --add-port=8080/tcp
sudo firewall-cmd --reload
```

---

### Operations & Maintenance

```bash
# View container logs
docker compose logs -f puml-studio

# Restart the service
docker compose restart puml-studio

# Rebuild and deploy after code changes
docker compose up -d --build --force-recreate

# Stop and remove the container
docker compose down
```

---

### Customizing About Modal Links

Edit `src/config/appMeta.ts` before building to configure your app version, repository URL, license link, and developer attribution shown in the **About** dialog:

```ts
export const APP_META = {
  name: 'PUML Studio',
  version: '1.0.0',
  edition: 'Offline-first',
  developerName: 'Your Name or Team',
  developerUrl: 'https://github.com/your-username',
  githubUrl: 'https://github.com/your-username/puml-studio',
  licenseName: 'Apache License 2.0',
  licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
};
```

---

### Troubleshooting

#### Rocky Linux 9.2 Repository / Mirrorlist Errors During Build

Because `rockylinux:9.2` is a pinned point release, standard mirrorlists may fail if your environment cannot reach archived repos. You can point `dnf` to the official Rocky Linux Vault inside the `builder` and `runtime` stages of `Dockerfile` before running `dnf`:

```dockerfile
RUN sed -i 's|^mirrorlist=|#mirrorlist=|g' /etc/yum.repos.d/rocky*.repo \
    && sed -i 's|^#baseurl=http://dl.rockylinux.org/\$contentdir/\$releasever|baseurl=https://dl.rockylinux.org/vault/rocky/9.2|g' /etc/yum.repos.d/rocky*.repo
```

#### Nginx Permission Issues Under Podman / OpenShift

The container already runs as the non-root `nginx` user and listens on unprivileged port `8080`, storing its PID and temp files under `/tmp`. Ensure `--tmpfs /tmp` is mounted (already configured in `docker-compose.yml`).

---

## Credits & Traffic

- **Supported by:** Google AI
- **Auditor:** mandor888
- **Repository License:** Apache License 2.0

![Visitor Count](https://visitor-badge.laobi.icu/badge?page_id=your-username.puml-studio)

> **Note for offline staging:** The visitor badge above is only loaded by GitHub when viewing this `README.md` online. Replace `your-username.puml-studio` with your GitHub repository ID to track your own traffic. The PUML Studio web application itself makes **zero** external network requests at runtime.
