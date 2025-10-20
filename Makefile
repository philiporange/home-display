STATIC_DIR := static
JS_DIR := $(STATIC_DIR)/js
CSS_DIR := $(STATIC_DIR)/css
EXT_DIR := $(STATIC_DIR)/external

JS_FILES := $(wildcard $(JS_DIR)/*.js)
CSS_FILES := $(wildcard $(CSS_DIR)/*.css)
EXT_JS_FILES := $(wildcard $(EXT_DIR)/*.js)
EXT_CSS_FILES := $(wildcard $(EXT_DIR)/*.css)

MINIFIED_JS := $(patsubst $(JS_DIR)/%.js,$(JS_DIR)/%.min.js,$(JS_FILES))
MINIFIED_CSS := $(patsubst $(CSS_DIR)/%.css,$(CSS_DIR)/%.min.css,$(CSS_FILES))
MINIFIED_EXT_JS := $(patsubst $(EXT_DIR)/%.js,$(EXT_DIR)/%.min.js,$(EXT_JS_FILES))
MINIFIED_EXT_CSS := $(patsubst $(EXT_DIR)/%.css,$(EXT_DIR)/%.min.css,$(EXT_CSS_FILES))


# Default target
all: $(MINIFIED_JS) $(MINIFIED_CSS) $(MINIFIED_EXT_JS) $(MINIFIED_EXT_CSS)

# Rule to minimize JavaScript files
$(JS_DIR)/%.min.js: $(JS_DIR)/%.js
	uglifyjs $< -c -m -o $@

# Rule to minimize external JavaScript files
$(EXT_DIR)/%.min.js: $(EXT_DIR)/%.js
	uglifyjs $< -c -m -o $@

# Rule to minimize CSS files
$(CSS_DIR)/%.min.css: $(CSS_DIR)/%.css
	cleancss -o $@ $<

# Rule to minimize external CSS files
$(EXT_DIR)/%.min.css: $(EXT_DIR)/%.css
	cleancss -o $@ $<

# Clean target to remove minified files
clean:
	rm -f $(MINIFIED_JS) $(MINIFIED_CSS) $(MINIFIED_EXT_JS) $(MINIFIED_EXT_CSS)

# Run the server
run:
	python3 -m home_display.server

# Run the server in debug mode
debug:
	python3 -m home_display.server --debug

# Install dependencies
install:
	pip install -r requirements.txt

# Phony targets
.PHONY: all clean run debug install
