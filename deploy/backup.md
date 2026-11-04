# VPS Backup Transfer Procedure

Run these commands to transfer database and RustFS backups from your DigitalOcean Droplet to your local machine using a temporary HTTP server on port 80.

## Step 1: Prepare VPS (Run on VPS Web Console)
Stop active web services to free up port 80, then serve the current directory:

```bash
# Navigate to project directory
cd /root/projectname

# Stop Docker Compose containers
docker compose down

# Stop host Nginx (if running)
sudo systemctl stop nginx

# Start temporary Python HTTP server on port 80
python3 -m http.server 80
```

---

## Step 2: Download Backups (Run on Local Machine)
Open your local terminal and pull the latest backup archives:

```bash
# Navigate to your local backup destination
cd ~/Music/backups/projectname/

# Download Database backup (replace date if different)
curl -O http://{PUBLIC_IP_ADDRESS}/db-$(date +%Y-%m-%d).sql.gz

# Download RustFS backup (replace date if different)
curl -O http://{PUBLIC_IP_ADDRESS}/rustfs-$(date +%Y-%m-%d).tgz

# Verify downloaded file sizes
ls -lh
```

---

## Step 3: Restore VPS Web Services (Run on VPS Web Console)
After confirming the download sizes on your local machine:

1. Press `Ctrl + C` in the VPS terminal to kill the Python HTTP server.
2. Restart your regular web stack:

```bash
# Start Nginx service
sudo systemctl start nginx

# Start Docker Compose stack
cd /root/projectname
docker compose up -d

# Verify container status
docker ps
```