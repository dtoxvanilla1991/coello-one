# Flask Server

## Setup

Use Python 3.11. From the repository root:

```bash
make backend PYTHON=python3.11   # install the tracked dev lock into .venv; no resolution of .in files
make backend-dev                # run the Flask development server
make backend-lint               # Ruff (backend-lint-fix to auto-fix)
make -C flask-server format-check
```

For a manual runtime-only install, run from `flask-server/` in a fresh virtual environment:

```bash
python3.11 -m venv .venv
.venv/bin/python -m pip install --require-hashes -r requirements.txt
.venv/bin/python app.py
```

Use `requirements-dev.txt` instead to install the runtime dependencies plus local tooling in a single step.
Use `make backend-clean` and `make backend` to rebuild the shared `.venv` if its interpreter changes.

## Maintaining the locks

`requirements.in` declares runtime dependencies. The Flask, Flask-Cors and Werkzeug ranges
keep the verified patch floors and exclude untested major releases. `requirements-dev.in`
adds lint and packaging tools and constrains shared pins to `requirements.txt`.
`requirements-tools.in` pins the compiler and pip together because pip-tools depends on pip
internals; review their compatibility before changing either pin.

From the repository root:

```bash
make -C flask-server compile PYTHON=python3.11  # regenerate after editing any .in file
make backend-upgrade PYTHON=python3.11          # refresh to the latest versions allowed by the inputs
make backend PYTHON=python3.11                  # install the updated pins
make backend-ci PYTHON=python3.11               # fail on output drift without modifying either lock
```

Review and commit both generated `.txt` files with any input changes. Do not edit the locks by
hand. Compile on Python 3.11 on macOS or Linux (CI uses Linux); pip-tools resolves environment
markers for the interpreter and platform running the compiler.
