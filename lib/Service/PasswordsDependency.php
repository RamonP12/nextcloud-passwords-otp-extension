<?php

declare(strict_types=1);
namespace OCA\PasswordsOtp\Service;

use OCA\Passwords\Helper\Token\ApiTokenHelper;
use OCA\Passwords\Services\EnvironmentService;
use OCA\PasswordsOtp\AppInfo\Application;
use OCP\App\AppPathNotFoundException;
use OCP\App\IAppManager;
use ReflectionException;
use ReflectionMethod;
use RuntimeException;
use Throwable;

/** Global prerequisite only. User/group permissions remain a separate check. */
final class PasswordsDependency {
    public const APP_ID = 'passwords';
    // The installer checks use these exact builds. Runtime also accepts stable patch
    // builds in these release lines, subject to the metadata and interface checks.
    public const REVIEWED_VERSIONS = ['2026.11.20', '2026.12.20'];
    private const REQUIRED_METHODS = [
        ApiTokenHelper::class => ['getWebUiToken'],
        EnvironmentService::class => ['getUserId', 'isImpersonating'],
    ];

    public function __construct(private IAppManager $appManager) {}

    /** A stable, non-sensitive reason, or null when the prerequisite is satisfied. */
    public function reason(): ?string {
        try {
            $installed = $this->appManager->getAppInstalledVersions()[self::APP_ID] ?? '';
            if ($installed === '') return 'passwords-missing';
            $path = $this->appManager->getAppPath(self::APP_ID, true) . '/appinfo/info.xml';
            clearstatcache(true, $path);
            if (!is_file($path) || !is_readable($path)) return 'passwords-missing';
            // Core caches info.xml by mtime, which may be preserved by an update.
            $xml = @file_get_contents($path);
            if ($xml === false) return 'passwords-missing';
            $info = @simplexml_load_string($xml, \SimpleXMLElement::class, LIBXML_NONET);
            if ($info === false || (string) $info->id !== self::APP_ID) return 'passwords-missing';
            if (!$this->appManager->isEnabledForAnyone(self::APP_ID)) return 'passwords-disabled';
            if ((string) $info->version !== $installed) return 'passwords-update-pending';
            // Match exactly one ASCII patch digit in an explicitly reviewed line.
            if (!preg_match('/^[0-9]{4}\.[0-9]{2}\.2[0-9]$/D', $installed)
                    || !in_array(substr($installed, 0, -1) . '0', self::REVIEWED_VERSIONS, true)) {
                return 'passwords-incompatible';
            }
            foreach (self::REQUIRED_METHODS as $class => $methods) {
                foreach ($methods as $name) {
                    $method = new ReflectionMethod($class, $name);
                    if (!$method->isPublic() || $method->isStatic() || $method->isAbstract()
                            || $method->getNumberOfRequiredParameters() !== 0) return 'passwords-api-incompatible';
                }
            }
            return null;
        } catch (AppPathNotFoundException) {
            return 'passwords-missing';
        } catch (ReflectionException) {
            return 'passwords-api-incompatible';
        } catch (Throwable) {
            return 'passwords-unavailable';
        }
    }

    /** A new installation can fail before its installed_version is registered. */
    public function checkInstallation(): void {
        $versions = $this->appManager->getAppInstalledVersions();
        if (($versions[Application::APP_ID] ?? '') !== '') return;
        $reason = $this->reason();
        if ($reason !== null) {
            $ranges = array_map(static fn(string $v): string => $v . '–' . substr($v, 0, -1) . '9', self::REVIEWED_VERSIONS);
            throw new RuntimeException('Passwords OTP cannot be enabled. Install and enable a compatible Passwords '
                . implode(' or ', $ranges)
                . ' build and complete any pending updates. Reason: ' . $reason);
        }
    }
}
