
run:
	uv run --env-file .env main.py

test:
	uv run pytest -q

lint:
	uv run ruff check . && uv run ruff format --check .

format:
	uv run ruff format . && uv run ruff check --fix .

revision:
	uv run --env-file .env alembic revision --autogenerate -m "$(m)"

upgrade:
	uv run --env-file .env alembic upgrade head

downgrade:
	uv run --env-file .env alembic downgrade -1

clear:
	clear
