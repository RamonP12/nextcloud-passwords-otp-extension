<?php

declare(strict_types=1);
namespace OCA\PasswordsOtp\Service;
use OCA\Passwords\Helper\Token\ApiTokenHelper;
use OCA\Passwords\Services\EnvironmentService;
use OCP\App\IAppManager;
use OCP\IUserSession;
use OCP\Server;
use Throwable;
/** Internal upstream helper, deliberately isolated; no privileged fallback or direct SQL. */
final class PasswordsAuthAdapter {
    public function __construct(private IAppManager $appManager, private IUserSession $userSession,
        private PasswordsDependency $dependency) {}
    /** Internal decision only. Never serialize the UID or dependency details in session-status. */
    public function currentAccess(): array {
        try {
            $user = $this->userSession->getUser();
            if ($user === null) return ['status' => 'unauthenticated', 'reason' => 'login-required'];
            $reason = $this->dependency->reason();
            if ($reason !== null) return ['status' => 'unavailable', 'reason' => $reason];
            if (!$this->appManager->isEnabledForUser('passwords', $user)) {
                return ['status' => 'denied', 'reason' => 'passwords-disabled'];
            }
            $environment = Server::get(EnvironmentService::class);
            if (!($environment instanceof EnvironmentService)) return ['status' => 'unavailable', 'reason' => 'integration-unavailable'];
            if ($environment->isImpersonating()) return ['status' => 'denied', 'reason' => 'impersonation-denied'];
            $uid = $user->getUID();
            if (!is_string($uid) || $uid === '') return ['status' => 'unavailable', 'reason' => 'integration-unavailable'];
            if ($environment->getUserId() !== $uid) return ['status' => 'denied', 'reason' => 'user-context-mismatch'];
            return ['status' => 'ready', 'uid' => $uid];
        } catch (Throwable) { return ['status' => 'unavailable', 'reason' => 'integration-error']; }
    }
    public function currentValidUid(): ?string {
        return $this->currentAccess()['uid'] ?? null;
    }
    public function acquire(): array {
        $access = $this->currentAccess();
        if ($access['status'] !== 'ready') return ['status' => 'unavailable', 'reason' => $access['reason']];
        try {
            $helper = Server::get(ApiTokenHelper::class);
            if (!($helper instanceof ApiTokenHelper)) return ['status' => 'unavailable', 'reason' => 'integration-unavailable'];
            [$token, $login] = $helper->getWebUiToken();
            if (!is_string($token) || $token === '' || !is_string($login) || $login === '') {
                return ['status' => 'unavailable', 'reason' => 'empty-api-token'];
            }
            return ['status' => 'ready', 'login' => $login, 'token' => $token];
        } catch (Throwable) { return ['status' => 'unavailable', 'reason' => 'integration-error']; }
    }
}
