#import <Security/Security.h>
#import <string.h>
#import <stdlib.h>

static NSMutableDictionary *MGQuery(NSString *account) {
    return [@{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecAttrService: @"com.multigame.tokens",
        (__bridge id)kSecAttrAccount: account
    } mutableCopy];
}

extern "C" void MG_KeychainSet(const char *key, const char *value) {
    if (!key || !value) return;
    NSString *account = [NSString stringWithUTF8String:key];
    NSData *data = [[NSString stringWithUTF8String:value] dataUsingEncoding:NSUTF8StringEncoding];
    NSMutableDictionary *query = MGQuery(account);
    SecItemDelete((__bridge CFDictionaryRef)query);
    query[(__bridge id)kSecValueData] = data;
    query[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;
    SecItemAdd((__bridge CFDictionaryRef)query, NULL);
}

extern "C" const char *MG_KeychainGet(const char *key) {
    if (!key) return NULL;
    NSMutableDictionary *query = MGQuery([NSString stringWithUTF8String:key]);
    query[(__bridge id)kSecReturnData] = @YES;
    query[(__bridge id)kSecMatchLimit] = (__bridge id)kSecMatchLimitOne;
    CFTypeRef result = NULL;
    OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
    if (status != errSecSuccess || result == NULL) return NULL;
    NSData *data = (__bridge_transfer NSData *)result;
    NSString *text = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    if (text == nil) return NULL;
    return strdup(text.UTF8String);
}

extern "C" void MG_KeychainFree(const char *value) {
    if (value) free((void *)value);
}

extern "C" void MG_KeychainRemove(const char *key) {
    if (!key) return;
    NSMutableDictionary *query = MGQuery([NSString stringWithUTF8String:key]);
    SecItemDelete((__bridge CFDictionaryRef)query);
}
