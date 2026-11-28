#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
case "${1:---check}" in
  --check|--publish|--rollback) action="${1:---check}" ;;
  *) printf '用法: %s [--check|--publish|--rollback]\n' "$0" >&2; exit 2 ;;
esac

host="${ROUNDTABLE_DEPLOY_HOST:-124.220.176.104}"
identity="${ROUNDTABLE_DEPLOY_KEY:-$HOME/.ssh/tencent-lighthouse-shanghai-demo}"
known_hosts="${ROUNDTABLE_DEPLOY_KNOWN_HOSTS:-$HOME/.ssh/tencent-lighthouse-shanghai-demo.known_hosts}"
[[ "$host" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || { printf '服务器地址无效。\n' >&2; exit 2; }
[[ -f "$identity" && -f "$known_hosts" ]] || { printf '找不到圆桌部署密钥或已核对的主机记录。\n' >&2; exit 2; }

ssh_options=(-i "$identity" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$known_hosts")
remote() { ssh "${ssh_options[@]}" "ubuntu@$host" "$@"; }

build_dir=''
cleanup() {
  if [[ -n "$build_dir" ]]; then rm -r -- "$build_dir"; fi
}
trap cleanup EXIT

if [[ "$action" != --rollback ]]; then
  build_dir=$(mktemp -d "${TMPDIR:-/tmp}/roundtable-friends.XXXXXXXX")
  npm run build -- --mode friends --outDir "$build_dir"
fi

receiver='sudo -n -u roundtable-ci /usr/local/bin/roundtable-friends-receive'
if [[ "$action" == --rollback ]]; then
  remote "$receiver rollback"
else
  COPYFILE_DISABLE=1 tar --format=ustar -C "$build_dir" -cf - index.html assets \
    | remote "$receiver ${action#--}"
fi

if [[ "$action" == --publish ]]; then
  if ! curl -fsS --max-time 10 "http://$host/" | cmp -s - "$build_dir/index.html"; then
    printf '服务器已切换入口，但公网核验未通过。请确认结果，必要时执行 --rollback。\n' >&2
    exit 1
  fi
else
  curl -fsS --max-time 10 -o /dev/null "http://$host/"
fi
