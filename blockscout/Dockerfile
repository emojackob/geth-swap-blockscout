FROM ghcr.io/blockscout/blockscout:9.0.2
USER root
# This release configures LoggerFileBackend independently for each log channel.
RUN config=/app/releases/9.0.2/sys.config \
 && grep -q 'keep => 19,max_bytes => 52428800' "$config" \
 && sed -i 's/keep => 19,max_bytes => 52428800/keep => 2,max_bytes => 8388608/g' "$config" \
 && install -d -o blockscout -g blockscout /app/logs /app/logs/prod
USER blockscout
