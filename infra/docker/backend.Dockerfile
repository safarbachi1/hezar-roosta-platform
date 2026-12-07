# ==============================================================================
# Stage 1: Composer Dependencies (Multi-stage, no dev tools or secrets in final)
# ==============================================================================
FROM composer:2.8 AS composer_deps

WORKDIR /app
COPY backend/composer.json backend/composer.lock* ./
RUN composer install \
    --no-dev \
    --no-interaction \
    --prefer-dist \
    --optimize-autoloader \
    --no-scripts \
    --ignore-platform-reqs

# ==============================================================================
# Stage 2: Production PHP 8.3-FPM Runtime (Non-root hardened)
# ==============================================================================
FROM php:8.3-fpm-alpine AS runtime

LABEL org.opencontainers.image.title="hezar-roosta-backend" \
      org.opencontainers.image.description="Hezar Roosta Laravel 11 API Backend"

RUN apk add --no-cache \
        bash \
        curl \
        fcgi \
        icu-libs \
        libpng \
        libjpeg-turbo \
        freetype \
        libzip \
        postgresql-libs \
        sqlite-libs \
    && apk add --no-cache --virtual .build-deps \
        $PHPIZE_DEPS \
        icu-dev \
        libpng-dev \
        libjpeg-turbo-dev \
        freetype-dev \
        libzip-dev \
        postgresql-dev \
        sqlite-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" \
        pdo \
        pdo_pgsql \
        pgsql \
        pdo_sqlite \
        bcmath \
        gd \
        intl \
        opcache \
        pcntl \
        zip \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps \
    && rm -rf /tmp/pear /var/cache/apk/*

# Create unprivileged runtime user (UID/GID 10001)
RUN addgroup -g 10001 -S appuser \
    && adduser -u 10001 -S -G appuser -h /var/www/html -s /sbin/nologin appuser

WORKDIR /var/www/html

# Copy hardened PHP & FPM configs
COPY infra/docker/php/php-prod.ini /usr/local/etc/php/conf.d/99-hezar-prod.ini
COPY infra/docker/php/www.conf /usr/local/etc/php-fpm.d/www.conf

# Copy application source & vendor dependencies
COPY --chown=appuser:appuser backend/ /var/www/html/
COPY --from=composer_deps --chown=appuser:appuser /app/vendor /var/www/html/vendor

# Strip any dev/secret files that must never be baked into an image
RUN rm -rf \
        /var/www/html/.env \
        /var/www/html/.env.* \
        /var/www/html/.git \
        /var/www/html/tests \
        /var/www/html/database/*.sqlite \
    && mkdir -p \
        /var/www/html/storage/app/private \
        /var/www/html/storage/framework/cache \
        /var/www/html/storage/framework/sessions \
        /var/www/html/storage/framework/views \
        /var/www/html/storage/logs \
        /var/www/html/bootstrap/cache \
    && chown -R appuser:appuser /var/www/html/storage /var/www/html/bootstrap/cache \
    && chmod -R 750 /var/www/html/storage /var/www/html/bootstrap/cache

EXPOSE 9000

USER appuser

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
    CMD php -r "if (@fsockopen('127.0.0.1', 9000, \$e, \$s, 2)) exit(0); exit(1);"

CMD ["php-fpm", "-F"]
