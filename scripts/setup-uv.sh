#!/usr/bin/env zsh

get_pinned_uv_version() {
    sed -nE 's/^required-version = "==([0-9]+\.[0-9]+\.[0-9]+)"$/\1/p' "$1/pyproject.toml"
}

setup_uv() {
    local root="$1"
    local version existing_uv existing_version uv_dir
    version="$(get_pinned_uv_version "$root")"
    if [[ ! "$version" =~ '^[0-9]+\.[0-9]+\.[0-9]+$' ]]; then
        echo "Error: Expected an exact uv required-version in pyproject.toml." >&2
        return 1
    fi

    uv_dir="$root/.tools/uv/$version"
    existing_uv="$(command -v uv || true)"
    existing_version=""
    if [ -n "$existing_uv" ]; then
        existing_version="$("$existing_uv" --version | awk '{print $2}')" || return 1
    fi

    if [ -x "$uv_dir/uv" ]; then
        if [ "$("$uv_dir/uv" --version | awk '{print $2}')" != "$version" ]; then
            echo "Error: Project-local uv at $uv_dir/uv does not match $version." >&2
            return 1
        fi
    elif [ "$existing_version" = "$version" ]; then
        echo "Using uv $version at $existing_uv."
        return 0
    else
        if [ -e "$uv_dir/uv" ] || [ -L "$uv_dir/uv" ]; then
            echo "Error: $uv_dir/uv exists but is not executable. Review it before retrying." >&2
            return 1
        fi
        echo "Installing project-local uv $version..."
        # An unmanaged installation does not modify shell profiles or existing uv installations.
        if ! fetch_url "https://astral.sh/uv/${version}/install.sh" | env -u UV_INSTALL_DIR -u CARGO_DIST_FORCE_INSTALL_DIR UV_UNMANAGED_INSTALL="$uv_dir" sh; then
            echo "Error: Failed to install project-local uv $version." >&2
            return 1
        fi
        if [ ! -x "$uv_dir/uv" ] || [ "$("$uv_dir/uv" --version | awk '{print $2}')" != "$version" ]; then
            echo "Error: Failed to install uv $version at $uv_dir/uv." >&2
            return 1
        fi
    fi

    if [ -n "$existing_uv" ] && [ "$existing_uv" != "$uv_dir/uv" ] && [ "$existing_version" != "$version" ]; then
        echo ""
        echo "⚠️  Found uv $existing_version at $existing_uv; this project requires $version."
        echo "Using the separate project-local copy at $uv_dir/uv for setup and the sourced shell."
        echo "Your existing uv was not changed. To use it instead, install uv $version with its"
        echo "package manager or installer, then check 'command -v uv' and 'uv --version' in a new shell."
        echo "See README.md for details."
        echo ""
    else
        echo "Using project-local uv $version at $uv_dir/uv."
    fi
    export PATH="$uv_dir:$PATH"
}
