.PHONY: run infra infra-down lan lan-down api ui test lint

# Start local infrastructure (Postgres, Redis, LiveKit dev server).
infra:
	docker compose --profile dev up -d

infra-down:
	docker compose --profile dev --profile lan down

# HTTPS on https://$$LAN_IP for phones on the same Wi-Fi (set LAN_IP in ./.env).
# Run `make run` (or api + ui) alongside it.
lan:
	docker compose --profile dev --profile lan up -d

lan-down:
	docker compose --profile lan down

# Run the API and UI together. Ctrl+C stops both.
run:
	@trap 'kill 0' INT TERM EXIT; \
	$(MAKE) -C api run & \
	(cd frontend && npm run dev) & \
	wait

api:
	$(MAKE) -C api run

ui:
	cd frontend && npm run dev

test:
	$(MAKE) -C api test

lint:
	$(MAKE) -C api lint
	cd frontend && npx tsc --noEmit && npx eslint src
