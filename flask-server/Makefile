PYTHON ?= python3
VENV ?= ../.venv
VENV_PYTHON := $(VENV)/bin/python
FLASK_HOST ?= localhost
FLASK_PORT ?= 3500
FLASK_DEBUG_FLAG ?= --debug
LOCKS := requirements.txt requirements-dev.txt
PIP_COMPILE := CUSTOM_COMPILE_COMMAND='make -C flask-server compile' "$(abspath $(VENV_PYTHON))" -m piptools compile
PIP_COMPILE_FLAGS := --resolver=backtracking --strip-extras --allow-unsafe --generate-hashes \
	--no-emit-index-url --no-emit-trusted-host --newline=lf --quiet
RUFF := "$(VENV_PYTHON)" -m ruff

.PHONY: format format-check lint lint-fix venv install dev clean-venv pip-tools compile ci-check upgrade

venv:
	@PY_CMD=$$(command -v $(PYTHON)); \
	if [ -z "$$PY_CMD" ]; then \
		echo "[error] Python executable '$(PYTHON)' not found. Set PYTHON=/path/to/python3"; \
		exit 1; \
	fi; \
	if [ ! -d "$(VENV)" ] || [ ! -x "$(VENV_PYTHON)" ]; then \
		echo "[info] Creating virtual environment at $(VENV) with $$PY_CMD"; \
		"$$PY_CMD" -m venv "$(VENV)"; \
	else \
		SHEBANG=$$(head -n 1 "$(VENV_PYTHON)" 2>/dev/null); \
		if echo "$$SHEBANG" | grep -q '^#!'; then \
			VENV_BASE=$${SHEBANG#\#!}; \
			if [ ! -x "$$VENV_BASE" ]; then \
				echo "[warn] Virtualenv interpreter $$VENV_BASE missing; rebuilding"; \
				rm -rf "$(VENV)"; \
				"$$PY_CMD" -m venv "$(VENV)"; \
			fi; \
		fi; \
	fi
	@echo "[ok] Virtual environment ready at $(VENV)"

pip-tools: venv
	@"$(VENV_PYTHON)" -c 'import sys; sys.exit(0 if sys.version_info[:2] == (3, 11) else "Lock generation requires Python 3.11")'
	@echo "[info] Ensuring pip-tools is available"
	@"$(VENV_PYTHON)" -m pip --disable-pip-version-check install -r requirements-tools.in >/dev/null

install: venv
	@echo "[info] Installing backend dependencies"
	@"$(VENV_PYTHON)" -m pip --disable-pip-version-check install --require-hashes -r requirements-dev.txt >/dev/null
	@echo "[ok] Backend dependencies installed"

compile upgrade ci-check: pip-tools
	@set -e; \
	mkdir -p .cache; \
	scratch=.cache/lock-check.$$$$; \
	mkdir "$$scratch"; \
	trap 'rm -rf "$$scratch"' EXIT; \
	trap 'exit 1' HUP INT TERM; \
	cp requirements*.in "$$scratch"; \
	for lock in $(LOCKS); do \
		if [ -f "$$lock" ] || [ "$@" = ci-check ]; then cp "$$lock" "$$scratch"; fi; \
	done; \
	(cd "$$scratch" && \
		$(PIP_COMPILE) $(PIP_COMPILE_FLAGS) $(if $(filter upgrade,$@),--upgrade) -o requirements.txt requirements.in && \
		$(PIP_COMPILE) $(PIP_COMPILE_FLAGS) $(if $(filter upgrade,$@),--upgrade) -o requirements-dev.txt requirements-dev.in); \
	if [ "$@" = ci-check ]; then \
		drift=0; \
		for lock in $(LOCKS); do diff -u "$$lock" "$$scratch/$$lock" || drift=1; done; \
		if [ "$$drift" = 1 ]; then echo "[error] Lock drift: run 'make -C flask-server compile' from the repository root"; exit 1; fi; \
		echo "[ok] Tracked lockfiles match pip-compile output"; \
	else \
		for lock in $(LOCKS); do mv "$$scratch/$$lock" "$$lock"; done; \
		echo "[ok] Compiled $(LOCKS)"; \
	fi

dev: install
	"$(VENV_PYTHON)" -m flask --app app.py run $(FLASK_DEBUG_FLAG) --host $(FLASK_HOST) --port $(FLASK_PORT)

clean-venv:
	rm -rf "$(VENV)"
	@echo "[ok] Removed virtual environment at $(VENV)"

format: install
	"$(VENV_PYTHON)" -m black .

format-check: install
	"$(VENV_PYTHON)" -m black --check .

lint: install
	$(RUFF) check .

lint-fix: install
	$(RUFF) check . --fix
