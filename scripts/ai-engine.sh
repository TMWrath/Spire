#!/bin/sh
set -eu
cd /models
url=https://huggingface.co/mradermacher/Qwen3-0.6B-heretic-abliterated-uncensored-GGUF/resolve/1f0e1e53ca0f707ea598c13b2fc5b588917cd887/Qwen3-0.6B-heretic-abliterated-uncensored.Q8_0.gguf
hash=a7d6bd3e00bbc2ab41f99bd436dc53b02e613b34855b4750d56370cbb1e8e558
status(){ printf %s "$1" > state.tmp; mv state.tmp state; }
run(){
 if [ ! -f model.gguf ]; then status downloading; curl -fLsS --connect-timeout 20 --max-time 1800 "$url" -o partial || return 1; file=partial; else file=model.gguf; fi
 status verifying; printf '%s  %s\n' "$hash" "$file" | sha256sum -c - >/dev/null || { rm -f "$file"; return 1; }; [ "$file" = model.gguf ] || mv partial model.gguf
 status starting; cd /app; exec /app/llama-server -m /models/model.gguf -c 1024 -t 2 -np 1 --host 0.0.0.0 --port 8080
}
if [ "${1:-}" = worker ]; then run; exit $?; fi
last=''; pid=''; status off
while :; do
 id=$(cat request 2>/dev/null || true)
 if [ "$id" != "$last" ] || [ -f remove ]; then
  if [ -n "$pid" ]; then kill -TERM -- "-$pid" 2>/dev/null || /bin/kill -TERM -- "-$pid" 2>/dev/null || true; wait "$pid" || true; pid=''; fi
  rm -f partial; status off
  if [ -f remove ]; then rm -f model.gguf remove; fi
  last=$id
  if [ -n "$id" ]; then setsid /bin/sh /opt/spire-ai.sh worker & pid=$!; fi
 fi
 if [ -n "$pid" ]; then if ! kill -0 "$pid" 2>/dev/null; then wait "$pid" || true; pid=''; status failed; elif [ "$(cat state)" = starting ] && curl -fsS --max-time 2 http://127.0.0.1:8080/health >/dev/null 2>&1; then status ready; fi; fi
 sleep 1
done
