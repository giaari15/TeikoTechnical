.PHONY: setup pipeline dashboard clean

PYTHON ?= python
OUTPUTS := outputs

setup:
	$(PYTHON) -m pip install --upgrade pip
	$(PYTHON) -m pip install -r requirements.txt
	cd dashboard && npm install

pipeline:
	@mkdir -p $(OUTPUTS)
	$(PYTHON) load_data.py
	$(PYTHON) scripts/summary.py
	$(PYTHON) scripts/analysis.py
	$(PYTHON) scripts/subset.py
	@echo ""
	@echo "Pipeline complete. Outputs in $(OUTPUTS)/"
	@ls -1 $(OUTPUTS)

dashboard:
	@echo "API       -> http://localhost:8000  (docs at /docs)"
	@echo "Dashboard -> http://localhost:5173"
	@trap 'kill 0' EXIT INT TERM; \
	  $(PYTHON) -m uvicorn api:app --port 8000 & \
	  (cd dashboard && npm run dev) & \
	  wait

clean:
	rm -f cell_counts.db
	rm -rf $(OUTPUTS)