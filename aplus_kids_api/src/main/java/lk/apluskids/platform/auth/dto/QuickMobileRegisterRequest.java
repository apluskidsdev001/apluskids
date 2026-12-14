package lk.apluskids.platform.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record QuickMobileRegisterRequest(
    @NotBlank(message = "Please enter your name.")
    @Size(min = 2, max = 120, message = "Name must be between 2 and 120 characters.")
    String fullName,

    @NotBlank(message = "Please enter your mobile number.")
    @Size(min = 7, max = 25, message = "Enter a valid mobile number.")
    String phone,

    @NotBlank(message = "Please create a password.")
    @Size(min = 8, max = 128, message = "Password must be at least 8 characters.")
    String password,

    @Size(max = 120, message = "Hometown must be 120 characters or fewer.")
    String hometown,

    boolean rememberMe
) {}
