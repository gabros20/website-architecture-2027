#!/usr/bin/env bash
# Locks a fresh Debian or Ubuntu server. Run once as root: bash harden.sh "ssh-ed25519 AAAA… you@laptop"
# Safe to run again. It never touches your data.
set -euo pipefail
key="${1:?Pass your public SSH key as the first argument}"
[ "$(id -u)" = 0 ] || { echo "Run as root" >&2; exit 1; }
case "$key" in ssh-ed25519\ *|ssh-rsa\ *|ecdsa-*|sk-*) ;; *) echo "That does not look like a public key" >&2; exit 1 ;; esac

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq ufw fail2ban unattended-upgrades ca-certificates curl docker.io docker-compose-v2 ||
  apt-get install -yq ufw fail2ban unattended-upgrades ca-certificates curl docker.io docker-compose

id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys
grep -qxF "$key" /home/deploy/.ssh/authorized_keys || echo "$key" >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

cat > /etc/ssh/sshd_config.d/00-hardening.conf <<'CONF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
X11Forwarding no
MaxAuthTries 3
CONF
sshd -t
systemctl reload ssh

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443
ufw --force enable

# Docker publishes ports past ufw, so compose.yml must publish only 80 and 443.
cat > /etc/docker/daemon.json <<'CONF'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" }, "no-new-privileges": true, "live-restore": true }
CONF
systemctl restart docker
systemctl enable --now fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades
echo "Done. Check in a second window before you close this one: ssh deploy@$(hostname -I | awk '{print $1}')"
