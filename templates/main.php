<?php declare(strict_types=1);
$german = preg_match('/^de(?:[-_]|$)/i', $l->getLanguageCode()) === 1;
$language = $german ? 'de' : 'en';
?>
<div id="passwords-otp-app" data-template-build="1.3.1-dev" lang="<?php p($language); ?>">
    <p role="status"><?php p($german ? 'Sitzung wird geprüft…' : 'Checking session…'); ?></p>
    <noscript><?php p($german ? 'Zur Berechnung der OTP-Codes im Browser ist JavaScript erforderlich.' : 'JavaScript is required to calculate OTP codes in your browser.'); ?></noscript>
</div>
<div id="passwords-otp-dialog-host" lang="<?php p($language); ?>"></div>
