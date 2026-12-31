# Moonpost web rollout

The home card and games directory link to /games/moonpost/, which links to /moonpost/. Both routes are canonical and indexable. The internal analytics document is omitted from the sitemap.

Build the independent Flutter source with version 3.50.3 and locked packages. Run flutter build web --release --no-web-resources-cdn --no-wasm-dry-run --base-href=/moonpost/ and import with python3 scripts/import_moonpost.py /path/to/build/web. From the website repository run bundle exec rake test. Run tool/browser_smoke.py and tool/media_smoke.py from the game repository with STAGE pointing to the rendered _site. For the dedicated stream run tool/ga_smoke.py. The last command sends only explicit debug events.

GA4 property 572113873 and stream 16662445210 use measurement ID G-2D64YBHD7D for the playable URL. Enhanced measurement is disabled. The landing uses the ordinary site tag. Only a fresh opt-in on the playable route starts the game tag. It uses separately prefixed session cookies scoped to /moonpost/, with advertising consent denied. Withdrawal clears the cookies and stops new events.

Before merging require passing website checks, gameplay and audio regression tests, and a verification of the real debug events in the new GA4 property. After Pages deploys, verify the live entry path, local game assets, consent, privacy, sitemap and canonical URLs. Use Search Console to inspect each eligible canonical route and submit at most one indexing request per URL.

To roll back, revert the Moonpost integration commit through a reviewed PR and check Pages and restored navigation. Keep unrelated changes in place. To disable game analytics alone, clear the stream meta in the source and rebuild and import.
