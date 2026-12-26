// Build and ad-hoc sign only inside the controller's private temporary directory.
#import <Foundation/Foundation.h>
#import <Virtualization/Virtualization.h>
#import <sys/stat.h>
#import <unistd.h>

static VZVirtualMachine *machine;

static BOOL isolated(void) {
    return !machine.networkDevices.count && !machine.socketDevices.count &&
           !machine.directorySharingDevices.count;
}

@interface Lifecycle : NSObject <VZVirtualMachineDelegate>
@end

@implementation Lifecycle
- (void)guestDidStopVirtualMachine:(VZVirtualMachine *)guest {
    exit(isolated() ? 0 : 1);
}
- (void)virtualMachine:(VZVirtualMachine *)guest didStopWithError:(NSError *)error {
    exit(1);
}
@end

static Lifecycle *lifecycle;

static VZVirtioConsolePortConfiguration *channel(NSString *name, NSFileHandle *input,
                                                  NSFileHandle *output) {
    VZVirtioConsolePortConfiguration *port = [[VZVirtioConsolePortConfiguration alloc] init];
    port.name = name;
    port.attachment = [[VZFileHandleSerialPortAttachment alloc] initWithFileHandleForReading:input
                                                                       fileHandleForWriting:output];
    return port;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        BOOL validateOnly = argc == 2 && !strcmp(argv[1], "--validate");
        if (!validateOnly && (argc != 2 || strcmp(argv[1], "--boot"))) return 1;
        struct stat in, out;
        if (fstat(STDIN_FILENO, &in) || fstat(STDOUT_FILENO, &out) ||
            !S_ISFIFO(in.st_mode) || !S_ISFIFO(out.st_mode)) return 1;
        // Also bound the VM lifetime if the parent disappears during a transfer.
        alarm(180);
        if (![VZVirtualMachine isSupported]) return 1;
        VZVirtualMachineConfiguration *config = [[VZVirtualMachineConfiguration alloc] init];
        config.CPUCount = 2;
        config.memorySize = 2ULL << 30;
        config.networkDevices = @[];
        config.socketDevices = @[];
        config.directorySharingDevices = @[];
        config.entropyDevices = @[[[VZVirtioEntropyDeviceConfiguration alloc] init]];
        VZEFIBootLoader *efi = [[VZEFIBootLoader alloc] init];
        efi.variableStore = [[VZEFIVariableStore alloc]
            initCreatingVariableStoreAtURL:[NSURL fileURLWithPath:@"efi.vars"] options:0 error:NULL];
        if (!efi.variableStore) return 1;
        config.bootLoader = efi;

        // Never attach the artifact, a host directory or the original boot image.
        NSMutableArray *disks = [NSMutableArray array];
        for (NSString *name in @[@"boot.raw", @"seed.iso"]) {
            VZDiskImageStorageDeviceAttachment *disk = [[VZDiskImageStorageDeviceAttachment alloc]
                initWithURL:[NSURL fileURLWithPath:name] readOnly:[name isEqualToString:@"seed.iso"] error:NULL];
            if (!disk) return 1;
            [disks addObject:[[VZVirtioBlockDeviceConfiguration alloc] initWithAttachment:disk]];
        }
        config.storageDevices = disks;
        VZVirtioConsoleDeviceConfiguration *console = [[VZVirtioConsoleDeviceConfiguration alloc] init];
        console.ports[0] = channel(@"quarantine.input", [NSFileHandle fileHandleWithStandardInput], nil);
        console.ports[1] = channel(@"quarantine.output", nil, [NSFileHandle fileHandleWithStandardOutput]);
        config.consoleDevices = @[console];
        if (![config validateWithError:NULL]) return 1;
        if (validateOnly) return 0;

        machine = [[VZVirtualMachine alloc] initWithConfiguration:config];
        if (!machine || !isolated()) return 1;
        lifecycle = [Lifecycle new];
        machine.delegate = lifecycle;
        [machine startWithCompletionHandler:^(NSError *error) {
            if (error || !isolated()) exit(1);
        }];
        dispatch_main();
    }
}
